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


def benchmark(directory, output, repeats, timing=False):
    with (directory / "truth.csv").open(encoding="utf-8") as f:
        truth = [dict(r, start=float(r["start"]), end=float(r["end"])) for r in csv.DictReader(f)]
    detectors = {"base": Detector(), "midpoint": Detector()} if timing else {"base": Detector(), "roadside": RoadsideDetector()}
    hz, misses = (2, 1) if timing else (1, 0)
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
                        build(db, key, detector, hz, misses, midpoint_people=mode == "midpoint")
                        elapsed = time.perf_counter() - tic
                        pred = [dict(r, video=name) for r in db.execute(
                            "SELECT label,start,end FROM clips WHERE video_id=? ORDER BY start,label", (key,)
                        )]
                        actual = [r for r in truth if r["video"] == name]
                        matched = {j for _, j in matching_pairs(pred, actual)}
                        short = {j for j, r in enumerate(actual) if r["end"]-r["start"] <= 2.000001}
                        duration = db.execute("SELECT duration FROM videos WHERE id=?", (key,)).fetchone()[0]
                        interior = {j for j in short if actual[j]["start"] > 0 and actual[j]["end"] < duration - 1e-6}
                        batch.append(dict(interior=len(interior), interior_tp=len(interior & matched), video=name, run=run+1, mode=mode, truth=len(actual),
                                          tp=len(matched), fp=len(pred)-len(matched), short=len(short),
                                          short_tp=len(short & matched), short_matches="|".join(map(str,sorted(short & matched))),
                                          calls=detector.net.calls-before, elapsed=round(elapsed,5)))
                    results.extend(batch)
                    print(run+1, mode, {k:round(sum(r[k] for r in batch),3) for k in
                          ("truth","tp","fp","short","short_tp","interior","interior_tp","calls","elapsed")}, flush=True)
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
    parser.add_argument("--timing", action="store_true", help="compare pedestrian boundaries at the React defaults of 2 Hz and one miss")
    args = parser.parse_args()
    cv2.setNumThreads(4)
    benchmark(args.directory, args.out, args.repeats, args.timing)
