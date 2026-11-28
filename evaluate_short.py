"""Measure short-interval retrieval with fixed, cut-aware, or spatially packed inference."""
import argparse
from copy import copy
import csv
import time
from pathlib import Path

import cv2
import numpy as np
from detector import DEFAULT_CUT_DELTA, Detector, scan_video
from evaluate import matching_pairs
from indexer import CUT_CONFIDENCE, SegmentBuilder, ShotSegments


class CountingNetwork:
    def __init__(self, network):
        self.network = network
        self.calls = 0

    def forward(self):
        self.calls += 1
        return self.network.forward()

    def setInput(self, blob):
        self.network.setInput(blob)


def score_folder(directory, net, delta, cut_confidence, *, spatial=False):
    net = copy(net)
    net.net = CountingNetwork(net.net)
    with (directory / "truth.csv").open(encoding="utf-8") as file:
        truth = [dict(row, start=float(row["start"]), end=float(row["end"])) for row in csv.DictReader(file)]
    rows = []
    for path in sorted(directory.glob("*.mp4")):
        builder = ShotSegments(1, 0, cut_confidence, estimate_person_start=spatial) if delta else SegmentBuilder(1, 0)
        calls_before = net.net.calls
        start = time.perf_counter()
        duration = scan_video(path, net, 1, builder.add, on_cut=builder.cut if delta else None, cut_delta=delta,
                              street_layout=spatial)
        pred = [dict(segment, video=path.name) for segment in builder.finish(duration)]
        elapsed = time.perf_counter() - start
        actual = [s for s in truth if s["video"] == path.name]
        pairs = matching_pairs(pred, actual)
        short = {j for j,t in enumerate(actual) if t["end"] - t["start"] <= 2.000001}
        matched = {j for _,j in pairs}
        person_short = {j for j in short if actual[j]["label"] == "person"}
        person_tp = sum(actual[j]["label"] == "person" for j in matched)
        subsecond = {j for j in short if actual[j]["end"] - actual[j]["start"] <= 1.000001}
        labels_present = {s["label"] for s in actual}
        rows.append(dict(dataset=directory.name,video=path.name, mode="spatial" if spatial else str(delta or "fixed"),
                         cut_confidence=cut_confidence if delta else "",
                         seconds=duration,truth=len(actual),tp=len(pairs),fp=len(pred)-len(pairs),
                         short=len(short),short_tp=len(short & matched),
                         short_matches="|".join(str(j) for j in sorted(short & matched)),
                         person_short=len(person_short), person_short_tp=len(person_short & matched),
                         person_fp=sum(s["label"] == "person" for s in pred)-person_tp,
                         subsecond=len(subsecond),subsecond_tp=len(subsecond & matched),
                         absent_class_fp=sum(s["label"] not in labels_present for s in pred),
                         calls=net.net.calls-calls_before,elapsed=round(elapsed,4)))
    return rows


def summarize(rows):
    summary = {k: sum(r[k] for r in rows) for k in ("seconds","truth","tp","fp","short","short_tp","calls","elapsed")}
    summary["recall"] = summary["tp"] / summary["truth"] if summary["truth"] else None
    summary["short_recall"] = summary["short_tp"] / summary["short"] if summary["short"] else None
    return summary


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("data", nargs="+", type=Path)
    parser.add_argument("--deltas", type=int, nargs="+", default=[0, DEFAULT_CUT_DELTA], help="0 = previous fixed grid")
    parser.add_argument("--cut-confidence", type=float, default=CUT_CONFIDENCE)
    parser.add_argument("--out", required=True, type=Path)
    parser.add_argument("--street-layout", action="store_true", help="compare the cut-aware baseline and single-pass street layout")
    parser.add_argument("--repeats", type=int, default=1, help="reverse the order on alternate timing runs")
    parser.add_argument("--threads", type=int, help="set the OpenCV CPU thread count for timing")
    args = parser.parse_args()
    if args.threads:
        cv2.setNumThreads(args.threads)
    net = Detector()
    net.predict(np.zeros((640, 640, 3), dtype=np.uint8))
    results = []
    modes = [(DEFAULT_CUT_DELTA, False), (DEFAULT_CUT_DELTA, True)] if args.street_layout else [(d, False) for d in args.deltas]
    for run in range(args.repeats):
        for delta, probe in (modes if run % 2 == 0 else reversed(modes)):
            for folder in args.data:
                rows = score_folder(folder, net, delta, args.cut_confidence, spatial=probe)
                results.extend(dict(run=run+1, **row) for row in rows)
                print(run+1, "spatial" if probe else delta, folder.name, summarize(rows), flush=True)
    with args.out.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    main()
