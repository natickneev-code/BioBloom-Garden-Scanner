"""Shrink the ONNX model by storing its weights as 8-bit integers, while every calculation
still runs in full 32-bit precision (weights are turned back into floats inside the model).

Static quantization (quantize.py) also rounds the activations, which costs EfficientNet about
10 points of accuracy. Rounding only the weights, one scale per output channel, keeps the
download about 3x smaller than the full model and loses almost nothing.

Writes out/biobloom-plants-w8.onnx and adds its accuracy to out/report.json.
"""
import json, os
from pathlib import Path

import numpy as np, onnx, onnxruntime as ort
from onnx import helper, numpy_helper
from PIL import Image
from torchvision import transforms as T

ROOT = Path(__file__).parent
DATA = Path(os.environ.get("DATA", ROOT / "data"))
OUT = Path(os.environ.get("OUT", ROOT / "out"))
src, dst = OUT / "biobloom-plants.onnx", OUT / "biobloom-plants-w8.onnx"

model = onnx.load(str(src))
opset = next(o.version for o in model.opset_import if o.domain in ("", "ai.onnx"))
assert opset >= 13, f"per-channel DequantizeLinear needs opset 13+, model has {opset}"
g = model.graph
inits = {t.name: t for t in g.initializer}

# Which weight inputs to compress, and along which axis the output channels run.
targets = {}
for node in g.node:
    if node.op_type == "Conv" and node.input[1] in inits:
        targets[node.input[1]] = 0
    elif node.op_type == "Gemm" and node.input[1] in inits:
        trans_b = next((a.i for a in node.attribute if a.name == "transB"), 0)
        targets[node.input[1]] = 0 if trans_b else 1
    elif node.op_type == "MatMul" and node.input[1] in inits:
        targets[node.input[1]] = 1

new_inits, new_nodes, before, after = [], [], 0, 0
for t in g.initializer:
    w = numpy_helper.to_array(t)
    before += w.nbytes
    if t.name not in targets or w.size < 256 or w.dtype != np.float32:
        new_inits.append(t); after += w.nbytes
        continue
    axis = targets[t.name]
    reduce_axes = tuple(i for i in range(w.ndim) if i != axis)
    scale = np.abs(w).max(axis=reduce_axes) / 127.0
    scale[scale == 0] = 1e-8
    shape = [1] * w.ndim; shape[axis] = -1
    q = np.clip(np.round(w / scale.reshape(shape)), -127, 127).astype(np.int8)
    new_inits += [
        numpy_helper.from_array(q, t.name + "_q"),
        numpy_helper.from_array(scale.astype(np.float32), t.name + "_scale"),
        numpy_helper.from_array(np.zeros_like(scale, dtype=np.int8), t.name + "_zp"),
    ]
    after += q.nbytes + scale.nbytes * 2
    new_nodes.append(helper.make_node("DequantizeLinear", [t.name + "_q", t.name + "_scale", t.name + "_zp"],
                                      [t.name], name=t.name + "_dq", axis=axis))

del g.initializer[:]
g.initializer.extend(new_inits)
nodes = new_nodes + list(g.node)          # dequantize nodes first keeps the graph in order
del g.node[:]
g.node.extend(nodes)
onnx.checker.check_model(model)
onnx.save(model, str(dst))
print(f"compressed {len(new_nodes)} weight tensors: {before/1e6:.1f} MB -> {after/1e6:.1f} MB of weights")

# ---------- accuracy check on the held-out test photos ----------
classes = json.loads((OUT / "labels.json").read_text())
idx = {c["slug"]: i for i, c in enumerate(classes)}
split = json.loads((OUT / "split.json").read_text())
SIZE, MEAN, STD = 224, (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
tf = T.Compose([T.Resize(int(SIZE / 0.875)), T.CenterCrop(SIZE), T.ToTensor(), T.Normalize(MEAN, STD)])

def accuracy(path):
    sess = ort.InferenceSession(str(path), providers=["CPUExecutionProvider"])
    right = 0
    for i in range(0, len(split["test"]), 64):
        batch = split["test"][i:i + 64]
        x = np.stack([tf(Image.open(DATA / p).convert("RGB")).numpy() for p in batch])
        pred = sess.run(None, {"image": x})[0].argmax(1)
        right += int((pred == np.array([idx[p.split("/")[1]] for p in batch])).sum())
    return right / len(split["test"])

report = json.loads((OUT / "report.json").read_text())
report["w8_onnx_top1"] = accuracy(dst)
report["w8_mb"] = round(dst.stat().st_size / 1e6, 1)
(OUT / "report.json").write_text(json.dumps(report, indent=1))
print({k: report.get(k) for k in ("fp32_onnx_top1", "w8_onnx_top1", "int8_onnx_top1", "onnx_mb", "w8_mb", "int8_mb")})
