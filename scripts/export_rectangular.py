"""Export the bundled YOLOv8n weights with a rectangular anchor grid (requires onnx)."""
import argparse
from pathlib import Path

import numpy as np
import onnx
from onnx import numpy_helper


def export(source, output, width, height, person_head=None):
    if width % 32 or height % 32:
        raise ValueError("Input dimensions must be multiples of stride 32")
    model = onnx.load(source)
    dims = model.graph.input[0].type.tensor_type.shape.dim
    dims[2].dim_value, dims[3].dim_value = height, width
    grids, strides = [], []
    for stride in (8, 16, 32):
        y, x = np.indices((height // stride, width // stride), dtype=np.float32)
        grids.append(np.stack((x.ravel(), y.ravel())) + .5)
        strides.append(np.full(x.size, stride, dtype=np.float32))
    anchors = np.concatenate(grids, axis=1)[None]
    count = anchors.shape[2]
    constants = {
        "/model.22/Constant_9": anchors,
        "/model.22/Constant_10": anchors,
        "/model.22/Constant_12": np.concatenate(strides)[None],
        "/model.22/dfl/Constant": np.array([1, 4, 16, count], dtype=np.int64),
        "/model.22/dfl/Constant_1": np.array([1, 4, count], dtype=np.int64),
    }
    for node in model.graph.node:
        if node.name in constants:
            node.attribute[0].t.CopyFrom(numpy_helper.from_array(constants[node.name]))
    model.graph.output[0].type.tensor_type.shape.dim[2].dim_value = count
    if person_head is not None:
        tensors = {t.name:t for t in model.graph.initializer}
        with np.load(person_head) as fitted:
            for i in range(2):
                for kind in ("weight", "bias"):
                    name = f"model.22.cv3.{i}.2.{kind}"
                    tensor = tensors[name]
                    array = numpy_helper.to_array(tensor).copy()
                    array[0] = fitted[f"{kind}_{i}"]
                    tensor.CopyFrom(numpy_helper.from_array(array, name))
    onnx.checker.check_model(model)
    output.parent.mkdir(parents=True, exist_ok=True)
    onnx.save(model, output)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("output", type=Path)
    parser.add_argument("--width", type=int, default=960)
    parser.add_argument("--height", type=int, default=544)
    parser.add_argument("--person-head", type=Path)
    args = parser.parse_args()
    export(Path(__file__).resolve().parents[1] / "models/yolov8n.onnx", args.output, args.width, args.height, args.person_head)
