"""YOLOv8n COCO ONNX inference on CPU, including letterbox and per-class NMS."""
from pathlib import Path

import cv2
import numpy as np
from pedestrian import PedestrianProbe

MODEL = Path(__file__).parent / "models" / "yolov8n.onnx"
LABELS = {0: "person", 2: "car"}
ZH = {"person": "行人", "car": "汽车"}


class Detector:
    def __init__(self, model=MODEL):
        self.net = cv2.dnn.readNetFromONNX(str(model))

    def predict(self, frame, confidence=0.25):
        h, w = frame.shape[:2]
        scale = min(640 / w, 640 / h)
        nw, nh = round(w * scale), round(h * scale)
        left, top = (640 - nw) // 2, (640 - nh) // 2
        canvas = np.full((640, 640, 3), 114, dtype=np.uint8)
        canvas[top:top + nh, left:left + nw] = cv2.resize(frame, (nw, nh))
        self.net.setInput(cv2.dnn.blobFromImage(canvas, 1 / 255, swapRB=True))
        rows = self.net.forward()[0].T
        class_ids = rows[:, 4:].argmax(axis=1)
        output = []
        for class_id, label in LABELS.items():
            selected = rows[(class_ids == class_id) & (rows[:, 4 + class_id] >= confidence)]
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


DEFAULT_CUT_DELTA = 30


def thumbnail(frame, hits):
    for label, score, (x, y, xx, yy) in hits:
        cv2.rectangle(frame, (x,y), (xx,yy), (70,220,120), 2)
        cv2.putText(frame, f"{label} {score:.2f}", (x,max(14,y-4)),
                    cv2.FONT_HERSHEY_SIMPLEX, 0.5, (70,220,120), 1)
    h,w = frame.shape[:2]
    preview = cv2.resize(frame, (480,max(1,round(h*480/w))))
    return cv2.imencode(".jpg", preview)[1].tobytes()


def scan_video(path, detector, hz, consume, confidence=0.25, *, on_cut=None,
               cut_delta=DEFAULT_CUT_DELTA, on_person_support=None):
    """Deliver one sample at a time and return the decoded video duration."""
    cap = cv2.VideoCapture(str(path))
    next_t, last_t = 0.0, -1.0
    previous = None
    confirm_at = None
    probe = PedestrianProbe(hz) if on_person_support is not None else None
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
                    on_cut(t)
                    if probe:
                        probe.cut(t)
                    confirm_at = t + 0.2
            confirm = confirm_at is not None and t + 0.00001 >= confirm_at
            if confirm:
                confirm_at = None
            if not (regular or cut or confirm):
                if probe:
                    probe.remember(t, frame, next_t)
                continue
            if regular:
                next_t = (int((t + 0.00001) * hz) + 1) / hz
            hits = detector.predict(frame, confidence)
            if probe:
                support = probe.check(t, frame, hits, detector)
                if support:
                    prior_t, prior_frame, hit = support
                    on_person_support(prior_t, [hit], thumbnail(prior_frame, [hit]))
            consume((t, hits, thumbnail(frame, hits) if hits else None))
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

