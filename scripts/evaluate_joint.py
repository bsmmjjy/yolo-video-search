"""Measure same-frame person/car retrieval against the intersection of annotated intervals."""
import argparse
import csv
import sys
import tempfile
from collections import defaultdict
from contextlib import closing
from pathlib import Path

import cv2

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from detector import Detector, PAIR
from evaluate import metrics
from storage import build, connect, ingest


def evaluate(directory):
    intervals = defaultdict(lambda: defaultdict(list))
    with (directory / "truth.csv").open(encoding="utf8") as f:
        for r in csv.DictReader(f):
            intervals[r["video"]][r["label"]].append((float(r["start"]), float(r["end"])))
    truth = []
    for name, labels in intervals.items():
        for a,b in labels["person"]:
            for c,d in labels["car"]:
                if max(a,c) < min(b,d):
                    truth.append(dict(video=name, label=PAIR, start=max(a,c), end=min(b,d)))
    predictions = []
    detector = Detector()
    with tempfile.TemporaryDirectory() as home, closing(connect(home)) as db:
        for path in sorted(directory.glob("*.mp4")):
            with path.open("rb") as f:
                key = ingest(db,home,path.name,f)
            build(db,key,detector,2,1)
            rows = db.execute("SELECT label,start,end FROM clips WHERE video_id=? AND label=?", (key,PAIR))
            predictions.extend(dict(r,video=path.name) for r in rows)
    return metrics(predictions,truth)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    args = parser.parse_args()
    cv2.setNumThreads(4)
    print(evaluate(args.directory))
