"""YOLOv8n COCO ONNX inference on CPU, including letterbox and per-class NMS."""
from pathlib import Path

import cv2
import numpy as np

MODEL = Path(__file__).parent / "models" / "yolov8n.onnx"
LABELS = {0: "person", 1: "bicycle", 2: "car", 3: "motorcycle", 5: "bus", 6: "train",
          14: "bird", 15: "cat", 16: "dog", 24: "backpack", 39: "bottle", 56: "chair"}
ZH = {"person": "行人", "bicycle": "自行车", "car": "汽车", "motorcycle": "摩托车",
      "bus": "公交车", "train": "火车", "bird": "鸟", "cat": "猫", "dog": "狗",
      "backpack": "背包", "bottle": "瓶子", "chair": "椅子"}
PAIR = "person+car"


class Detector:
    def __init__(self, model=MODEL, *, input_size=(640, 640)):
        self.input_size = input_size
        self.net = cv2.dnn.readNetFromONNX(str(model))

    def predict(self, frame, confidence=0.25):
        h, w = frame.shape[:2]
        width, height = self.input_size
        scale = min(width / w, height / h)
        nw, nh = round(w * scale), round(h * scale)
        left, top = (width - nw) // 2, (height - nh) // 2
        canvas = frame
        if (h, w) != (height, width):
            canvas = np.full((height, width, 3), 114, dtype=np.uint8)
            canvas[top:top + nh, left:left + nw] = cv2.resize(frame, (nw, nh))
        self.net.setInput(cv2.dnn.blobFromImage(canvas, 1 / 255, swapRB=True))
        rows = self.net.forward()[0].T
        if rows.shape[1] == 85:
            scores = rows[:, 84]
            selected = rows[scores >= .2]
            self.person_hints = []
            for q in sorted(selected, key=lambda q: -q[84]):
                x, y, bw, bh = q[:4]
                box = (max(0, int((x-bw/2-left)/scale)), max(0, int((y-bh/2-top)/scale)),
                       min(w, int((x+bw/2-left)/scale)), min(h, int((y+bh/2-top)/scale)))
                if box[2] > box[0] and box[3] > box[1]:
                    self.person_hints.append((float(q[84]), box))
                if len(self.person_hints) == 12:
                    break
        # Only anchors above an indexed class threshold can survive the full COCO class vote.
        target_scores = rows[:, 4:84]
        eligible = np.logical_or.reduce([target_scores[:, i] >= confidence for i in LABELS])
        rows = rows[eligible]
        class_ids = rows[:, 4:84].argmax(axis=1)
        output = []
        for class_id, label in LABELS.items():
            selected = rows[class_ids == class_id]
            if not len(selected):
                continue
            scores = selected[:, 4 + class_id].tolist()
            boxes = selected[:, :4].copy()
            boxes[:, :2] -= boxes[:, 2:] / 2
            for idx in cv2.dnn.NMSBoxes(boxes.tolist(), scores, confidence, 0.45):
                i = int(idx)
                x, y, bw, bh = boxes[i]
                coords = (max(0, int((x-left)/scale)), max(0, int((y-top)/scale)),
                          min(w, int((x+bw-left)/scale)), min(h, int((y+bh-top)/scale)))
                if coords[2] > coords[0] and coords[3] > coords[1]:
                    output.append((label, scores[i], coords))
        return output

    def predict_street(self, frame, confidence=0.25):
        """Use letterbox padding for two enlarged views without another forward pass."""
        height, width = frame.shape[:2]
        scale = 640 / max(width, height)
        full_height = round(height * scale)
        pad = (640 - full_height) // 2
        if pad < 85:
            return self.predict(frame, confidence)
        canvas = np.full((640, 640, 3), 114, dtype=np.uint8)
        canvas[pad : pad + full_height] = cv2.resize(frame, (640, full_height))
        crop_width = round(width * 0.55)
        crop_height = min((pad - 20) * crop_width // 640, round(height * 0.52))
        crop_y = round(height * 0.54 - crop_height / 2)
        zoom = 640 / crop_width
        strip_height = round(crop_height * zoom)
        # Keep the original image at its normal letterbox position.
        views = [(pad, full_height, 0, 0, scale)]
        for left, row in ((0, 0), (width - crop_width, 640 - strip_height)):
            crop = frame[crop_y : crop_y + crop_height, left : left + crop_width]
            canvas[row : row + strip_height] = cv2.resize(crop, (640, strip_height))
            views.append((row, strip_height, left, crop_y, zoom))
        hits = []
        for label, score, (x, y, right, bottom) in self.predict(canvas, confidence):
            for view_index, (row, band, left, top, factor) in enumerate(views):
                if not row <= (y + bottom) / 2 < row + band:
                    continue
                coords = (
                    left + int(x / factor),
                    top + int(max(y - row, 0) / factor),
                    left + int(right / factor),
                    top + int(min(bottom - row, band) / factor),
                )
                if view_index == 0 or (
                    label == "person"
                    and score >= 0.65
                    and coords[3] - coords[1] < 0.45 * height
                ):
                    hits.append((label, score, coords))
                break
        return suppress_duplicate_people(hits, confidence)


def suppress_duplicate_people(hits, confidence):
    people = [hit for hit in hits if hit[0] == "person"]
    if len(people) < 2:
        return hits
    boxes = [(x, y, r - x, b - y) for _, _, (x, y, r, b) in people]
    keep = cv2.dnn.NMSBoxes(boxes, [hit[1] for hit in people], confidence, 0.45)
    return [hit for hit in hits if hit[0] != "person"] + [people[int(i)] for i in keep]


class RoadsideDetector(Detector):
    """One full view plus three enlarged roadside strips for landscape dashcam footage."""

    def predict(self, frame, confidence=0.25):
        height, width = frame.shape[:2]
        if height > width * .75 or width < 448:
            return super().predict(frame, confidence)

        canvas = np.full((640, 640, 3), 114, dtype=np.uint8)
        full_width = 448
        full_height = round(height * full_width / width)
        canvas[:full_height, :full_width] = cv2.resize(frame, (full_width, full_height))
        # Three adjacent views overlap by 8% of a crop to protect targets on a seam.
        crop_width = round(width / (3 - 2 * .08))
        strip_height = (640 - full_height) // 3 - 8
        crop_height = min(height, round(strip_height * crop_width / 640))
        crop_y = max(0, min(height - crop_height, round(.44 * height - crop_height / 2)))
        views = [(0, full_width, full_height, 0, 0, width, height)]
        for i in range(3):
            left = round(i * (width - crop_width) / 2)
            row = full_height + i * (strip_height + 8) + 8
            crop = frame[crop_y:crop_y+crop_height, left:left+crop_width]
            canvas[row:row+strip_height] = cv2.resize(crop, (640, strip_height))
            views.append((row, 640, strip_height, left, crop_y, crop_width, crop_height))

        hits = []
        for label, score, (x, y, right, bottom) in super().predict(canvas, confidence):
            for row, w, h, left, top, source_w, source_h in views:
                if (x + right) / 2 >= w or not row <= (y + bottom) / 2 < row + h:
                    continue
                if row == 0 or (label == "person" and score >= .4):
                    coords = (left + int(x * source_w / w),
                              top + int(max(0, y-row) * source_h / h),
                              left + int(min(w, right) * source_w / w),
                              top + int(min(h, bottom-row) * source_h / h))
                    if coords[2] > coords[0] and coords[3] > coords[1]:
                        hits.append((label, score, coords))
                break
        return suppress_duplicate_people(hits, confidence)


DEFAULT_CUT_DELTA = 30


def scan_video(path, detector, hz, consume, confidence=0.25, *, on_cut=None,
               cut_delta=DEFAULT_CUT_DELTA, street_layout=False, phase=0.0, include_time=None):
    """Deliver one sample at a time and return the decoded video duration."""
    cap = cv2.VideoCapture(str(path))
    next_t, last_t = phase, -1.0
    previous = None
    confirm_at = None
    last_cut = float("-inf")
    try:
        fps = cap.get(cv2.CAP_PROP_FPS)
        if not cap.isOpened() or fps <= 0 or hz <= 0:
            raise ValueError("视频无法解码或帧率无效")
        i = 0
        while cap.grab():
            t = cap.get(cv2.CAP_PROP_POS_MSEC) / 1000
            if t <= last_t:
                t = max(last_t + 1/fps, i/fps)
            last_t = t
            i += 1
            regular = t + 0.00001 >= next_t
            if regular:
                next_t = phase + (int((t - phase + 0.00001) * hz) + 1) / hz
                if include_time is not None and not include_time(t):
                    consume((t, [], None))
                    continue
            if not regular and on_cut is None:
                continue
            ok, frame = cap.retrieve()
            if not ok:
                raise ValueError(f"无法解码 {t:.2f} 秒处的视频帧")
            cut = False
            if on_cut is not None:
                signature = cv2.resize(frame, (32, 18), interpolation=cv2.INTER_AREA)
                cut = previous is not None and cv2.absdiff(previous, signature).mean() >= cut_delta
                previous = signature
                if cut:
                    last_cut = t
                    on_cut(t)
                    confirm_at = t + 0.2
            confirm = confirm_at is not None and t + 0.00001 >= confirm_at
            if confirm:
                confirm_at = None
            if not (regular or cut or confirm):
                continue
            if street_layout and t-last_cut >= 2:
                hits = detector.predict_street(frame, confidence)
            else:
                hits = detector.predict(frame, confidence)
            thumb = None
            if hits:
                for label, score, (x, y, xx, yy) in hits:
                    cv2.rectangle(frame, (x,y), (xx,yy), (70,220,120), 2)
                    cv2.putText(frame, f"{label} {score:.2f}", (x,max(14,y-4)),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (70,220,120), 1)
                h,w = frame.shape[:2]
                preview = cv2.resize(frame, (480,max(1,round(h*480/w))))
                thumb = cv2.imencode(".jpg", preview)[1].tobytes()
            consume((t, hits, thumb))
        if i == 0:
            raise ValueError("视频中没有可解码的帧")
        return last_t + 1/fps
    finally:
        cap.release()


def analyze(path, detector, hz=2, confidence=0.25):
    """Collect samples for experiments that reuse detections across settings."""
    samples = []
    duration = scan_video(path, detector, hz, samples.append, confidence)
    return samples, duration

