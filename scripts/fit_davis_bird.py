"""Fit the COCO bird class projection on DAVIS videos and test on separate sequences."""
import argparse
import sys
from pathlib import Path

import cv2
import numpy as np
import onnx
from onnx import helper, numpy_helper, TensorProto
from PIL import Image

from fit_person_head import fit, overlap_with_people

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from detector import Detector, MODEL

BIRD = 14
TRAIN = {"mallard-water": True, "mallard-fly": True, "bus": False, "dog-agility": False}
TEST = {"blackswan": True, "flamingo": True, "dog": False, "camel": False}


def samples(root, split, step):
    for name, annotated in split.items():
        for path in sorted((root / "JPEGImages/480p" / name).glob("*.jpg"))[::step]:
            frame = cv2.imread(str(path))
            boxes = []
            if annotated:
                mask = np.asarray(Image.open(root / "Annotations/480p" / name / (path.stem + ".png")))
                for instance in np.unique(mask):
                    if instance in (0, 255):
                        continue
                    ys, xs = np.where(mask == instance)
                    boxes.append((xs.min(), ys.min(), xs.max()+1, ys.max()+1))
            yield name, frame, np.asarray(boxes, dtype=float).reshape(-1, 4)


def fit_projection(examples, class_id, output, baseline_sampling=False):
    model = onnx.load(MODEL)
    tensors = {t.name: t for t in model.graph.initializer}
    outputs = [model.graph.output[0].name]
    for i, size in enumerate((80, 40, 20)):
        name = f"/model.22/cv3.{i}/cv3.{i}.1/act/Mul_output_0"
        model.graph.output.append(helper.make_tensor_value_info(name, TensorProto.FLOAT, [1,80,size,size]))
        outputs.append(name)
    net = cv2.dnn.readNetFromONNX(np.frombuffer(model.SerializeToString(), np.uint8))
    batches = [[], [], []]
    rng = np.random.default_rng(17)
    for _, frame, boxes in examples:
        h, w = frame.shape[:2]
        scale = 640 / max(h, w)
        nw, nh = round(w*scale), round(h*scale)
        x, y = (640-nw)//2, (640-nh)//2
        canvas = np.full((640,640,3), 114, np.uint8)
        canvas[y:y+nh,x:x+nw] = cv2.resize(frame,(nw,nh))
        net.setInput(cv2.dnn.blobFromImage(canvas, 1/255, swapRB=True))
        raw, *features = net.forward(outputs)
        offset = 0
        for fmap, batch in zip(features,batches):
            vectors = fmap[0].reshape(80,-1).T
            rows = raw[0,:,offset:offset+len(vectors)].T
            offset += len(vectors)
            overlaps = overlap_with_people(rows, boxes*scale+[x,y,x,y])
            neg = np.flatnonzero(overlaps < .2)
            hard = neg[np.argsort(rows[neg,4+class_id])[-32:]]
            if not baseline_sampling:
                # Include ordinary background anchors alongside high-scoring false candidates.
                hard = np.union1d(hard, rng.choice(neg, min(256, len(neg)), replace=False))
            idx = np.r_[np.flatnonzero(overlaps >= .5), hard]
            batch.append((vectors[idx], overlaps[idx] >= .5))
    del model.graph.output[1:]
    for i,batch in enumerate(batches):
        x = np.vstack([v for v,_ in batch])
        y = np.concatenate([v for _,v in batch])
        if not y.any():
            continue
        key = f"model.22.cv3.{i}.2"
        wt, bt = [tensors[key+s] for s in (".weight",".bias")]
        w,b = numpy_helper.to_array(wt).copy(), numpy_helper.to_array(bt).copy()
        delta = fit(x,y,np.r_[w[class_id,:,0,0],b[class_id]])
        if not baseline_sampling:
            # Limit how far the small fitting set can move pretrained weights.
            delta *= .1
        w[class_id,:,0,0] += delta[:-1]
        b[class_id] += delta[-1]
        wt.CopyFrom(numpy_helper.from_array(w,wt.name))
        bt.CopyFrom(numpy_helper.from_array(b,bt.name))
        print("scale",i,"positives",y.sum(),"negatives",len(y)-y.sum(),flush=True)
    onnx.save(model,output)


def train(root, output, baseline_sampling=False):
    fit_projection(samples(root, TRAIN, 3), BIRD, output, baseline_sampling)


def evaluate(root, model):
    detector = Detector(model)
    counts = {name: [0,0,0] for name in TEST}
    for name, frame, gt in samples(root, TEST, 1):
        good = False
        for label, _, (a,b,c,d) in detector.predict(frame):
            if label != "bird":
                continue
            box = np.array([[(a+c)/2,(b+d)/2,c-a,d-b]])
            if np.max(overlap_with_people(box,gt)) >= .5:
                good = True
            else:
                counts[name][2] += 1
        counts[name][0] += 1
        counts[name][1] += int(good)
    print(model, "frames, localized frames, unmatched boxes", counts, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("davis", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--hard-only", action="store_true", help="reproduce the first, unblended fit")
    args = parser.parse_args()
    cv2.setNumThreads(4)
    train(args.davis,args.output,args.hard_only)
    for path in (MODEL,args.output):
        evaluate(args.davis,path)
