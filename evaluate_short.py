"""Compare fixed sampling and hard-cut resampling through the real indexing path."""
import argparse
import csv
import time
from pathlib import Path

from detector import DEFAULT_CUT_DELTA, Detector, scan_video
from evaluate import matching_pairs
from indexer import CUT_CONFIDENCE, SegmentBuilder, ShotSegments


def score_folder(directory, net, delta, cut_confidence):
    with (directory / "truth.csv").open(encoding="utf-8") as file:
        truth = [dict(row, start=float(row["start"]), end=float(row["end"])) for row in csv.DictReader(file)]
    rows = []
    for path in sorted(directory.glob("*.mp4")):
        builder = ShotSegments(1, 0, cut_confidence) if delta else SegmentBuilder(1, 0)
        calls = 0
        def consume(sample):
            nonlocal calls
            calls += 1
            builder.add(sample)
        start = time.perf_counter()
        duration = scan_video(path, net, 1, consume, on_cut=builder.cut if delta else None, cut_delta=delta)
        pred = [dict(segment, video=path.name) for segment in builder.finish(duration)]
        elapsed = time.perf_counter() - start
        actual = [s for s in truth if s["video"] == path.name]
        pairs = matching_pairs(pred, actual)
        short = {j for j,t in enumerate(actual) if t["end"] - t["start"] <= 2.000001}
        matched = {j for _,j in pairs}
        subsecond = {j for j in short if actual[j]["end"] - actual[j]["start"] <= 1.000001}
        labels_present = {s["label"] for s in actual}
        rows.append(dict(dataset=directory.name,video=path.name, mode=str(delta or "fixed"),
                         cut_confidence=cut_confidence if delta else "",
                         seconds=duration,truth=len(actual),tp=len(pairs),fp=len(pred)-len(pairs),
                         short=len(short),short_tp=len(short & matched),
                         short_matches="|".join(str(j) for j in sorted(short & matched)),
                         subsecond=len(subsecond),subsecond_tp=len(subsecond & matched),
                         absent_class_fp=sum(s["label"] not in labels_present for s in pred),
                         calls=calls,elapsed=round(elapsed,4)))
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
    args = parser.parse_args()
    net = Detector()
    results = []
    for delta in args.deltas:
        for folder in args.data:
            rows = score_folder(folder, net, delta, args.cut_confidence)
            results.extend(rows)
            print(delta,folder.name,summarize(rows),flush=True)
    with args.out.open("w", encoding="utf-8", newline="") as file:
        writer = csv.DictWriter(file, fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)


if __name__ == "__main__":
    main()
