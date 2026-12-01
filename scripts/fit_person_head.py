"""Fit the two fine-scale YOLO person logits on labeled BDD tracking windows."""
import argparse
import csv
import json
import zipfile
from pathlib import Path

import cv2
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper
from scipy.optimize import minimize
from scipy.special import expit

from export_rectangular import export


def overlap_with_people(rows, boxes):
    xy, wh = rows[:, :2], rows[:, 2:4]
    low, high = xy - wh / 2, xy + wh / 2
    area = wh.prod(axis=1)
    best = np.zeros(len(rows), dtype=np.float32)
    for a, b, c, d in boxes:
        intersect = np.maximum(0, np.minimum(high, (c,d)) - np.maximum(low, (a,b))).prod(axis=1)
        best = np.maximum(best, intersect / np.maximum(1, area + (c-a)*(d-b) - intersect))
    return best


def extract(model, dirs, archive, preliminary=None):
    # Keep the original inference output and read the feature vector feeding each
    # fine-scale person logit. The training-only outputs never enter the shipped graph.
    width, height = 832, 480
    outputs = [model.graph.output[0].name]
    for i, stride in enumerate((8, 16)):
        name = f"/model.22/cv3.{i}/cv3.{i}.1/act/Mul_output_0"
        outputs.append(name)
        model.graph.output.append(helper.make_tensor_value_info(
            name, TensorProto.FLOAT, [1, 80, height//stride, width//stride]))
    net = cv2.dnn.readNetFromONNX(np.frombuffer(model.SerializeToString(), np.uint8))
    rng = np.random.default_rng(42)
    samples = [[], []]
    with zipfile.ZipFile(archive) as labels:
        paths = {Path(p).stem:p for p in labels.namelist() if "/val/" in p and p.endswith(".json")}
        for directory in dirs:
            with (directory / "manifest.csv").open() as f:
                manifest = list(csv.DictReader(f))
            for item in manifest:
                video = item["video"]
                frames = {r["frameIndex"]:r for r in json.loads(labels.read(paths[Path(video).stem]))}
                cap = cv2.VideoCapture(str(directory/video))
                for j in range(int(item["frames"])):
                    ok, frame = cap.read()
                    if not ok:
                        raise ValueError(f"Missing frame {j} in {video}")
                    if j % 2:
                        continue
                    # Prepared clips are 960x540, source annotations are 1280x720.
                    canvas = np.full((height, width, 3), 114, dtype=np.uint8)
                    canvas[6:474] = cv2.resize(frame, (width, 468))
                    annotations = frames[int(item["source_frame"])+j]["labels"]
                    boxes = [[obj["box2d"][k] * width / 1280 + (6 if k.startswith("y") else 0)
                              for k in ("x1","y1","x2","y2")] for obj in annotations if obj["category"]=="pedestrian"]
                    net.setInput(cv2.dnn.blobFromImage(canvas, 1/255, swapRB=True))
                    raw, *features = net.forward(outputs)
                    start = 0
                    for scale, fmap in enumerate(features):
                        features_xy = fmap[0].reshape(80,-1).T
                        rows = raw[0,:,start:start+len(features_xy)].T
                        start += len(features_xy)
                        iou = overlap_with_people(rows, boxes)
                        pos = np.flatnonzero(iou >= .5)
                        neg = np.flatnonzero(iou < .2)
                        hard = neg[np.argsort(rows[neg,4])[-64:]]
                        if preliminary is not None:
                            w, b = preliminary[scale]
                            scores = features_xy @ w + b
                            mined = neg[np.argsort(scores[neg])[-64:]]
                            hard = np.union1d(hard, mined)
                        random = rng.choice(neg, min(96,len(neg)), replace=False)
                        neg = np.union1d(hard, random)
                        idx = np.r_[pos,neg]
                        samples[scale].append((features_xy[idx], (iou[idx]>=.5).astype(np.float32)))
                cap.release()
            print("extracted",directory,flush=True)
    return [(np.vstack([x for x,_ in s]), np.concatenate([y for _,y in s])) for s in samples]


def fit(x, y, original):
    # Fit a correction to the pretrained logit. Penalize movement away from
    # its original weights to preserve behavior on scarcely represented scenes.
    x = np.column_stack((x, np.ones(len(x)))).astype(np.float64)
    offset = x @ original
    def loss(delta):
        logits = offset + x @ delta
        reg = 12
        value = (np.logaddexp(0, logits) - y*logits).sum() + .5*reg*(delta@delta)
        gradient = x.T @ (expit(logits)-y) + reg*delta
        return value, gradient
    return minimize(loss, np.zeros_like(original), jac=True, method="L-BFGS-B",
                    options={"maxiter":150}).x


def head_weights(model):
    tensors = {t.name: numpy_helper.to_array(t) for t in model.graph.initializer}
    return [(tensors[f"model.22.cv3.{i}.2.weight"][0,:,0,0], tensors[f"model.22.cv3.{i}.2.bias"][0])
            for i in range(2)]


def fitted_model(path, samples):
    model = onnx.load(path)
    tensors = {t.name:t for t in model.graph.initializer}
    for i,(x,y) in enumerate(samples):
        key = f"model.22.cv3.{i}.2"
        wt, bt = (tensors[key+s] for s in (".weight",".bias"))
        w,b = numpy_helper.to_array(wt).copy(), numpy_helper.to_array(bt).copy()
        delta = fit(x,y,np.r_[w[0,:,0,0],b[0]])
        w[0,:,0,0] += delta[:-1]
        b[0] += delta[-1]
        wt.CopyFrom(numpy_helper.from_array(w,wt.name))
        bt.CopyFrom(numpy_helper.from_array(b,bt.name))
        print("stride",8*(i+1),"positive/negative",int(y.sum()),int(len(y)-y.sum()),flush=True)
    return model


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--labels", type=Path, required=True)
    parser.add_argument("--data", type=Path, nargs="+", required=True)
    parser.add_argument("--output", type=Path, required=True)
    parser.add_argument("--head-out", type=Path)
    args = parser.parse_args()
    cv2.setNumThreads(4)
    source = Path(__file__).resolve().parents[1] / "models/yolov8n.onnx"
    export(source, args.output, 832, 480)
    samples = extract(onnx.load(args.output), args.data, args.labels)
    first = fitted_model(args.output, samples)
    preliminary = head_weights(first)
    samples = extract(onnx.load(args.output), args.data, args.labels, preliminary)
    final = fitted_model(args.output, samples)
    onnx.save(final, args.output)
    if args.head_out:
        np.savez(args.head_out, **{key: value for i,(w,b) in enumerate(head_weights(final))
                for key,value in [(f"weight_{i}", w[:,None,None]), (f"bias_{i}", b)]})
