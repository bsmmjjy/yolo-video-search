"""Trace missed interior segments through both passes of the deployed gap probe."""
import argparse
import csv
import json
import zipfile
from pathlib import Path

import cv2

from audit_short import iou
from detector import Detector, scan_video
from evaluate import matching_pairs
from indexer import SegmentBuilder, ShotSegments


def run(directory, archive, probe_path, output):
    base = Detector()
    probe = Detector(probe_path, input_size=(832, 480))
    with (directory/"truth.csv").open() as f:
        truth = list(csv.DictReader(f))
    with (directory/"manifest.csv").open() as f:
        manifest = list(csv.DictReader(f))
    results = []
    with zipfile.ZipFile(archive) as labels:
        paths = {Path(p).stem:p for p in labels.namelist() if "/val/" in p and p.endswith(".json")}
        for item in manifest:
            name = item["video"]
            path = directory/name
            normal, extra, cuts = [], [], []
            builder = ShotSegments(2, 1, midpoint_people=True)
            def cut(t):
                cuts.append(t)
                builder.cut(t)
            def regular(sample):
                normal.append(sample[:2])
                builder.add(sample)
            duration = scan_video(path, base, 2, regular, on_cut=cut)
            original = builder.finish(duration)
            people = [r for r in original if r["label"]=="person"]
            def missing(t):
                return not any(r["start"]<=t<r["end"] for r in people)
            second = SegmentBuilder(2, 0, midpoint_people=True)
            def supplement(sample):
                t, hits, thumb = sample
                if missing(t):
                    extra.append((t,hits))
                second.add((t,[h for h in hits if h[0]=="person"],thumb))
            grid=[]
            def capture(sample):
                grid.append(sample[0])
                supplement(sample)
            scan_video(path, probe, 2, capture, confidence=.35, phase=.25, include_time=missing)
            candidates=second.finish(duration)
            accepted=[r for r in candidates if r["score"]>=.9 and r["end"]-r["start"]<=2
                      and grid[0]<r["start"] and r["end"]<=grid[-1]
                      and not any(r["start"]<=t<=r["end"] for t in cuts)
                      and not any(r["start"]<a["end"] and a["start"]<r["end"] for a in people)]
            pred=[dict(r,video=name) for r in original+accepted]
            actual=[dict(r,start=float(r["start"]),end=float(r["end"])) for r in truth if r["video"]==name]
            matched={j for _,j in matching_pairs(pred,actual)}
            frames={r["frameIndex"]:r for r in json.loads(labels.read(paths[path.stem]))}
            def aligned(t,hits):
                row=frames[int(item["source_frame"])+round(t*5)]
                boxes=[[o["box2d"][k]*.75 for k in ("x1","y1","x2","y2")] for o in row["labels"] if o["category"]=="pedestrian"]
                return max((s for l,s,b in hits if l=="person" and any(iou(b,g)>=.5 for g in boxes)),default=0)
            cap=cv2.VideoCapture(str(path))
            for j,r in enumerate(actual):
                a,b=r["start"],r["end"]
                if j in matched or not(0<a<b<duration-1e-6 and b-a<=2.000001):continue
                assert r["label"]=="person"
                def observed(series):return [(round(t,4),aligned(t,h)) for t,h in series if a<=round(t,4)<b]
                reg,ext=observed(normal),observed(extra)
                overlaps=[p for p in pred if p["label"]=="person" and a<p["end"] and p["start"]<b]
                dense=[]
                cap.set(cv2.CAP_PROP_POS_FRAMES,round(5*a))
                for idx in range(round(a*5),round(b*5)):
                    ok,frame=cap.read()
                    if not ok:raise ValueError(name)
                    dense.append((idx/5,aligned(idx/5,probe.predict(frame,.05))))
                best=max(s for _,s in dense)
                localized=max([s for _,s in reg+ext] or [0])
                if localized:
                    reason="index boundary" if overlaps else "indexed evidence filtered"
                elif best>=.35:reason="evidence on other frames"
                elif reg or ext:reason="no qualifying localized box"
                else:reason="no sample"
                results.append(dict(video=name,start=a,end=b,reason=reason,
                    regular="|".join(str(t) for t,_ in reg),probe="|".join(str(t) for t,_ in ext),
                    regular_score=max([round(s,3) for _,s in reg] or [0]),probe_score=max([round(s,3) for _,s in ext] or [0]),
                    dense_probe="|".join(f"{t}:{s:.3f}" for t,s in dense if s),
                    candidates="|".join(f'{p["start"]:.2f}-{p["end"]:.2f}@{p["score"]:.3f}' for p in candidates if a<p["end"] and p["start"]<b),
                    index="|".join(f'{p["start"]:.2f}-{p["end"]:.2f}' for p in overlaps)))
            cap.release()
    with output.open("w",newline="") as f:
        writer=csv.DictWriter(f,fieldnames=list(results[0]))
        writer.writeheader()
        writer.writerows(results)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    for key in ("directory","labels","probe","out"):
        parser.add_argument(key,type=Path)
    args=parser.parse_args()
    cv2.setNumThreads(4)
    run(args.directory,args.labels,args.probe,args.out)
