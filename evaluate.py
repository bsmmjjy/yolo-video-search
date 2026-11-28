"""Compare indexing settings on dev, evaluate the selected setting once on held-out sequences."""
import csv
import time
from pathlib import Path
from collections import defaultdict

from detector import Detector, ZH, analyze
from indexer import segments
from storage import ROOT


def metrics(pred, truth):
    candidates = []
    for i, p in enumerate(pred):
        for j, t in enumerate(truth):
            if (p["video"],p["label"]) != (t["video"],t["label"]):
                continue
            overlap = max(0, min(p["end"],t["end"]) - max(p["start"],t["start"]))
            union = max(p["end"],t["end"]) - min(p["start"],t["start"])
            if union and overlap / union >= 0.5:
                candidates.append((overlap/union,i,j))
    used_p, used_t, errors = set(), set(), []
    for _,i,j in sorted(candidates, reverse=True):
        if i not in used_p and j not in used_t:
            used_p.add(i)
            used_t.add(j)
            errors.append(abs(pred[i]["start"]-truth[j]["start"]))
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


if __name__ == "__main__":
    main()

