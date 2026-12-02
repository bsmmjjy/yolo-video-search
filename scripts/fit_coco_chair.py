"""Small chair-head adaptation study using disjoint subsets of COCO val2017."""

import argparse
import json
import sys
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from detector import Detector, MODEL
from fit_davis_bird import fit_projection


def iou(a, b):
    intersection = max(0, min(a[2], b[2]) - max(a[0], b[0])) * max(0, min(a[3], b[3]) - max(a[1], b[1]))
    union = (a[2]-a[0])*(a[3]-a[1]) + (b[2]-b[0])*(b[3]-b[1]) - intersection
    return intersection / union if union else 0


def partitions(data):
    boxes = defaultdict(lambda: defaultdict(list))
    crowd = defaultdict(set)
    ids = sorted(row["id"] for row in data["images"])
    for row in data["annotations"]:
        c, i = row["category_id"], row["image_id"]
        if c not in (2, 44, 62):
            continue
        if row["iscrowd"]:
            crowd[c].add(i)
        else:
            x, y, w, h = row["bbox"]
            boxes[c][i].append((x, y, x + w, y + h))

    def groups(c):
        usable = [i for i in ids if i not in crowd[c]]
        return [i for i in usable if i in boxes[c]], [i for i in usable if i not in boxes[c]]

    # Keep the initial three-class exploratory benchmark out of this study.
    explored = {i for c in (2, 44, 62) for group in groups(c) for i in group[:24]}
    pos, neg = ([i for i in seq if i not in explored] for seq in groups(62))
    return boxes[62], pos[:80] + neg[:80], pos[80:120] + neg[80:120], pos[120:200] + neg[120:200]


def get_photo(folder, i):
    name = f"{i:012}.jpg"
    path = folder / name
    if not path.exists():
        url = f"https://s3.amazonaws.com/images.cocodataset.org/val2017/{name}"
        r = requests.get(url, params={"image": i}, timeout=45)
        r.raise_for_status()
        path.write_bytes(r.content)
    return path


def training_examples(folder, ids, truth):
    for i in ids:
        image = cv2.imread(str(folder / f"{i:012}.jpg"))
        boxes = np.asarray(truth.get(i, []), dtype=float).reshape(-1, 4)
        yield i, image, boxes


def measure(detector, folder, ids, truth):
    tp = fp = fn = found = 0
    for i in ids:
        gt = list(truth.get(i, []))
        hits = sorted(
            (
                (s, b)
                for l, s, b in detector.predict(cv2.imread(str(folder / f"{i:012}.jpg")))
                if l == "chair"
            ),
            reverse=True,
        )
        localized = False
        for _, b in hits:
            vals = [iou(b, g) for g in gt]
            if vals and max(vals) >= 0.5:
                gt.pop(vals.index(max(vals)))
                tp += 1
                localized = True
            else:
                fp += 1
        fn += len(gt)
        found += int(localized)
    return dict(tp=tp, fp=fp, fn=fn, positive_images_found=found)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("annotations", type=Path)
    parser.add_argument("images", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    cv2.setNumThreads(4)
    gt, train_ids, test_ids, extra_ids = partitions(json.loads(args.annotations.read_bytes()))
    args.images.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda i: get_photo(args.images, i), train_ids + test_ids + extra_ids))
    fit_projection(training_examples(args.images, train_ids, gt), 56, args.output)
    for model in (MODEL, args.output):
        detector = Detector(model)
        for split, ids in (("first", test_ids), ("replication", extra_ids)):
            print(model, split, measure(detector, args.images, ids, gt), flush=True)
