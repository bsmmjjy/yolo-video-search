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


def audit(directory, archive, out):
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
            builder = ShotSegments(1, 0)

            def consume(sample):
                builder.add(sample)
                samples.append(sample[:2])

            duration = scan_video(directory / name, net, 1, consume, on_cut=builder.cut)
            predictions = [dict(r, video=name) for r in builder.finish(duration)]
            matched = {j for _, j in matching_pairs(predictions, actual)}
            for j, r in enumerate(actual):
                a, b = r["start"], r["end"]
                if j in matched or b-a > 2.000001:
                    continue
                observed, scores, heights = [], [], []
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
                        heights.append(round(gt[3]-gt[1]))
                        for cls, score, bbox in hits:
                            if cls == label:
                                same_class = True
                                overlap = iou(gt, bbox)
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
                                    best_localized_score=round(max(scores),3) if scores else "",
                                    overlapping_index="|".join(f'{p["start"]:.2f}-{p["end"]:.2f}' for p in overlapping)))
    with out.open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path)
    parser.add_argument("--labels",required=True,type=Path)
    parser.add_argument("--out",required=True,type=Path)
    args=parser.parse_args()
    cv2.setNumThreads(4)
    audit(args.directory,args.labels,args.out)
