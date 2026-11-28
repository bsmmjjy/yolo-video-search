"""Compare indexing settings on dev, evaluate the selected setting once on held-out sequences."""
import csv
import argparse
import time
from pathlib import Path
from collections import defaultdict

from detector import Detector, ZH, analyze
from indexer import segments
from storage import ROOT


def matching_pairs(pred, truth):
    candidates = []
    for i, p in enumerate(pred):
        for j, t in enumerate(truth):
            if (p["video"],p["label"]) != (t["video"],t["label"]):
                continue
            overlap = max(0, min(p["end"],t["end"]) - max(p["start"],t["start"]))
            union = max(p["end"],t["end"]) - min(p["start"],t["start"])
            if union and overlap / union >= 0.5:
                candidates.append((overlap/union,i,j))
    used_p, used_t, pairs = set(), set(), []
    for _,i,j in sorted(candidates, reverse=True):
        if i not in used_p and j not in used_t:
            used_p.add(i)
            used_t.add(j)
            pairs.append((i, j))
    return pairs


def metrics(pred, truth):
    errors = [abs(pred[i]["start"] - truth[j]["start"]) for i, j in matching_pairs(pred, truth)]
    tp = len(errors)
    precision = tp/len(pred) if pred else 0
    recall = tp/len(truth) if truth else 0
    return dict(truth=len(truth), predicted=len(pred), matched=tp, precision=precision,
                recall=recall, f1=2*tp/(len(pred)+len(truth)) if pred or truth else 0,
                start_mae=sum(errors)/tp if tp else None)


def main():
    net = Detector()
    data = ROOT / "demo"
    with (data / "truth.csv").open(encoding="utf-8") as f:
        truth = [dict(r,start=float(r["start"]),end=float(r["end"])) for r in csv.DictReader(f)]
    rows = []
    def run(split, hz, tolerances):
        subset = [t for t in truth if t["split"] == split]
        predictions = defaultdict(list)
        duration = 0
        tic = time.perf_counter()
        for video in sorted({t["video"] for t in subset}):
            frames, length = analyze(data/video, net, hz)
            duration += length
            for m in tolerances:
                predictions[m].extend(dict(video=video,**s) for s in segments(frames,length,hz,m))
        cost = (time.perf_counter()-tic)*60/duration
        for m in tolerances:
            for label in ("all","person","car"):
                pred = [s for s in predictions[m] if label=="all" or s["label"]==label]
                gt = [s for s in subset if label=="all" or s["label"]==label]
                rows.append(dict(split=split,hz=hz,misses=m,label=label,seconds_per_min=cost,**metrics(pred,gt)))
    for hz in (1,2,5):
        run("dev",hz,[0,1])
    best = max((r for r in rows if r["label"]=="all"),key=lambda r:(r["f1"],-r["hz"],-r["misses"]))
    run("test",best["hz"],[best["misses"]])
    with (ROOT/"docs"/"metrics.csv").open("w",newline="",encoding="utf-8") as f:
        w=csv.DictWriter(f,fieldnames=list(rows[0]))
        w.writeheader()
        w.writerows(rows)
    print("Selected on dev:",best)
    print("Held-out:",rows[-3:])


def compare(data, output):
    """Ablate the singleton rule on identical detections and list metrics by split."""
    with (data / "truth.csv").open(encoding="utf-8") as f:
        truth = [dict(r, start=float(r["start"]), end=float(r["end"])) for r in csv.DictReader(f)]
    net = Detector()
    rows = []
    for split in sorted({r["split"] for r in truth}):
        target = [r for r in truth if r["split"] == split]
        predictions = {"baseline": [], "confirmed": []}
        for video in sorted({r["video"] for r in target}):
            samples, duration = analyze(data / video, net, hz=1)
            for mode, threshold in (("baseline", 0), ("confirmed", .5)):
                clips = segments(samples, duration, hz=1, misses=0, singleton_confidence=threshold)
                predictions[mode].extend(dict(clip, video=video) for clip in clips)
        for mode, clips in predictions.items():
            for label in ("all", "person", "car"):
                selected = [s for s in clips if label == "all" or s["label"] == label]
                actual = [s for s in target if label == "all" or s["label"] == label]
                rows.append(dict(split=split, mode=mode, label=label, **metrics(selected, actual)))
    with output.open("w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    print(output.read_text(encoding="utf-8"))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--compare", type=Path, help="directory containing MP4s and truth.csv")
    parser.add_argument("--out", type=Path, default=ROOT / "docs" / "comparison.csv")
    args = parser.parse_args()
    if args.compare:
        compare(args.compare, args.out)
    else:
        main()

