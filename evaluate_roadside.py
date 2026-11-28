"""Benchmark real SQLite index builds on the same videos with both detectors."""
import argparse
import csv
import tempfile
import time
from pathlib import Path

import cv2
import numpy as np

from detector import Detector, RoadsideDetector
from evaluate import matching_pairs
from evaluate_short import CountingNetwork
from storage import build, connect, ingest


def benchmark(directory, output, repeats):
    with (directory / "truth.csv").open(encoding="utf-8") as f:
        truth = [dict(r, start=float(r["start"]), end=float(r["end"])) for r in csv.DictReader(f)]
    detectors = {"base": Detector(), "roadside": RoadsideDetector()}
    for detector in detectors.values():
        detector.predict(np.zeros((540, 960, 3), np.uint8))
        detector.net = CountingNetwork(detector.net)

    results = []
    with tempfile.TemporaryDirectory() as home:
        db = connect(home)
        try:
            videos = []
            for path in sorted(directory.glob("*.mp4")):
                with path.open("rb") as f:
                    videos.append((path.name, ingest(db, home, path.name, f)))
            for run in range(repeats):
                for mode in (detectors if run % 2 == 0 else reversed(detectors)):
                    detector = detectors[mode]
                    batch = []
                    for name, key in videos:
                        before = detector.net.calls
                        tic = time.perf_counter()
                        build(db, key, detector, 1, 0)
                        elapsed = time.perf_counter() - tic
                        pred = [dict(r, video=name) for r in db.execute(
                            "SELECT label,start,end FROM clips WHERE video_id=? ORDER BY start,label", (key,)
                        )]
                        actual = [r for r in truth if r["video"] == name]
                        matched = {j for _, j in matching_pairs(pred, actual)}
                        short = {j for j, r in enumerate(actual) if r["end"]-r["start"] <= 2.000001}
                        batch.append(dict(video=name, run=run+1, mode=mode, truth=len(actual),
                                          tp=len(matched), fp=len(pred)-len(matched), short=len(short),
                                          short_tp=len(short & matched), short_matches="|".join(map(str,sorted(short & matched))),
                                          calls=detector.net.calls-before, elapsed=round(elapsed,5)))
                    results.extend(batch)
                    print(run+1, mode, {k:round(sum(r[k] for r in batch),3) for k in
                          ("truth","tp","fp","short","short_tp","calls","elapsed")}, flush=True)
        finally:
            db.close()
    with output.open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--repeats", default=2, type=int)
    args = parser.parse_args()
    cv2.setNumThreads(4)
    benchmark(args.directory, args.out, args.repeats)
