"""Attach the fitted fine-scale pedestrian scores to the standard 640-square YOLO output."""
import argparse
from pathlib import Path

import numpy as np
import onnx
from onnx import helper, numpy_helper


def export_hints(output):
    models = Path(__file__).resolve().parents[1] / "models"
    model = onnx.load(models/"yolov8n.onnx")
    graph = model.graph
    def constant(name, value):
        graph.initializer.append(numpy_helper.from_array(value,name))
        return name
    shape = constant("hint_shape", np.array([1,1,-1], np.int64))
    parts = []
    with np.load(models/"street-person-head.npz") as weights:
        for i in (0, 1):
            features = f"/model.22/cv3.{i}/cv3.{i}.1/act/Mul_output_0"
            w = constant(f"hint_w{i}", weights[f"weight_{i}"][None])
            b = constant(f"hint_b{i}", weights[f"bias_{i}"].reshape(1))
            graph.node.append(helper.make_node("Conv",[features,w,b],[f"logit{i}"],kernel_shape=[1,1]))
            graph.node.append(helper.make_node("Sigmoid",[f"logit{i}"],[f"prob{i}"]))
            graph.node.append(helper.make_node("Reshape",[f"prob{i}",shape],[f"flat{i}"]))
            parts.append(f"flat{i}")
    parts.append(constant("unused_coarse_hints",np.zeros((1,1,400),np.float32)))
    graph.node.append(helper.make_node("Concat",parts,["hint_scores"],axis=2))
    original = graph.output[0]
    graph.node.append(helper.make_node("Concat",[original.name,"hint_scores"],["with_hints"],axis=1))
    original.name = "with_hints"
    original.type.tensor_type.shape.dim[1].dim_value = 85
    onnx.checker.check_model(model)
    output.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model,output)


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("output",type=Path)
    export_hints(parser.parse_args().output)
