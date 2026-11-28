"""Trace unmatched short intervals from sampled frames to the final indexed records."""
import argparse
import csv
import json
import zipfile
from pathlib import Path

import cv2

from detector import Detector, scan_video
from evaluate import matching_pairs
from indexer import ShotSegments


def iou(a, b):
    intersection = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    union = (a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - intersection
    return intersection / union if union else 0


def dense_check(path, net, frames, offset, start, end, label):
    """Recheck every annotated frame of one missed interval, including unsampled ones."""
    cap = cv2.VideoCapture(str(path))
    begin, stop = round(start * 5), round(end * 5)
    cap.set(cv2.CAP_PROP_POS_FRAMES, begin)
    best_score, best_time = 0, None
    category = {"person": "pedestrian", "car": "car"}[label]
    try:
        for idx in range(begin, stop):
            ok, frame = cap.read()
            if not ok:
                raise ValueError(f"Missing frame {idx} in {path}")
            boxes = [[obj["box2d"][k] * .75 for k in ("x1","y1","x2","y2")]
                     for obj in frames[offset + idx]["labels"] if obj["category"] == category]
            for name, score, box in net.predict(frame, .05):
                if name == label and score > best_score and any(iou(box, gt) >= .5 for gt in boxes):
                    best_score, best_time = score, idx / 5
    finally:
        cap.release()
    return (round(best_score, 3) or "", best_time)


def audit(directory, archive, out, interior=False):
    net = Detector()
    truth = list(csv.DictReader((directory / "truth.csv").open()))
    manifest = list(csv.DictReader((directory / "manifest.csv").open()))
    results = []
    with zipfile.ZipFile(archive) as labels:
        paths = {Path(p).stem: p for p in labels.namelist() if "/val/" in p and p.endswith(".json")}
        for video in manifest:
            name = video["video"]
            frames = {r["frameIndex"]: r for r in json.loads(labels.read(paths[Path(name).stem]))}
            offset = int(video["source_frame"])
            actual = [dict(r, start=float(r["start"]), end=float(r["end"])) for r in truth if r["video"] == name]
            samples = []
            hz, misses = (2, 1) if interior else (1, 0)
            builder = ShotSegments(hz, misses, midpoint_people=interior)

            def consume(sample):
                t, hits, thumb = sample
                builder.add((t, [h for h in hits if h[1] >= .25], thumb))
                samples.append(sample[:2])

            duration = scan_video(directory / name, net, hz, consume, confidence=.05 if interior else .25, on_cut=builder.cut)
            predictions = [dict(r, video=name) for r in builder.finish(duration)]
            matched = {j for _, j in matching_pairs(predictions, actual)}
            for j, r in enumerate(actual):
                a, b = r["start"], r["end"]
                if j in matched or b-a > 2.000001:
                    continue
                if interior and (a <= 0 or b >= duration - 1e-6):
                    continue
                observed, scores, heights = [], [], []
                widths, occlusions, raw_scores = [], [], []
                best_iou = 0.0
                same_class = False
                label = r["label"]
                for t, hits in samples:
                    t = round(t, 6)
                    if not a <= t < b:
                        continue
                    observed.append(t)
                    objects = frames[offset + round(t * 5)]["labels"]
                    for obj in objects:
                        if obj["category"] != {"car":"car", "person":"pedestrian"}[label]:
                            continue
                        box = obj["box2d"]
                        # Source 1280x720, prepared videos 960x540.
                        gt = tuple(box[k] * .75 for k in ("x1", "y1", "x2", "y2"))
                        widths.append(round(gt[2] - gt[0]))
                        occlusions.append(int(obj["attributes"]["occluded"]))
                        heights.append(round(gt[3]-gt[1]))
                        for cls, score, bbox in hits:
                            if cls == label:
                                overlap = iou(gt, bbox)
                                if overlap >= .5:
                                    raw_scores.append(score)
                                if score < .25:
                                    continue
                                same_class = True
                                best_iou = max(best_iou, overlap)
                                if overlap >= .5:
                                    scores.append(score)
                overlapping = [p for p in predictions if p["label"]==label and min(p["end"],b)>max(p["start"],a)]
                reason = "unsampled" if not observed else "detector" if not scores else "interval"
                if reason == "unsampled":
                    detail = "no sample"
                elif reason == "detector":
                    detail = "no class box" if not same_class else "no localized box"
                else:
                    detail = "interval boundary or merge" if overlapping else "filtered evidence"
                results.append(dict(video=name,label=label,start=a,end=b,reason=reason,detail=detail,
                                    best_box_iou=round(best_iou, 3) if same_class else "",
                                    sampled_seconds="|".join(map(str,observed)),gt_heights_px="|".join(map(str,heights)),
                                    gt_widths_px="|".join(map(str,widths)),occluded_boxes=sum(occlusions),
                                    gt_boxes=len(occlusions), diagnostic_localized_score=round(max(raw_scores),3) if raw_scores else "",
                                    best_localized_score=round(max(scores),3) if scores else "",
                                    overlapping_index="|".join(f'{p["start"]:.2f}-{p["end"]:.2f}' for p in overlapping)))
                if interior:
                    score, when = dense_check(directory / name, net, frames, offset, a, b, label)
                    results[-1].update(best_all_frames=score, best_frame_seconds=when)
    with out.open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path)
    parser.add_argument("--labels",required=True,type=Path)
    parser.add_argument("--out",required=True,type=Path)
    parser.add_argument("--interior", action="store_true")
    args=parser.parse_args()
    cv2.setNumThreads(4)
    audit(args.directory,args.labels,args.out,args.interior)
