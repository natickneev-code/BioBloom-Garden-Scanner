"""Evaluate the trained model on the held-out test photos, then export it for the browser.

Writes out/report.json (accuracy overall, per group, per species, common mix-ups)
and out/biobloom-plants.onnx (+ a check that ONNX Runtime gives the same answers).
"""
import io, json
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np, onnxruntime as ort, timm, torch
from PIL import Image
from torchvision import transforms as T

torch.set_num_threads(2)
ROOT = Path(__file__).parent
import os
DATA = Path(os.environ.get("DATA", ROOT / "data"))
OUT = Path(os.environ.get("OUT", ROOT / "out"))
classes = json.loads((OUT / "labels.json").read_text())
idx = {c["slug"]: i for i, c in enumerate(classes)}
split = json.loads((OUT / "split.json").read_text())
meta = {}
for g in ("invasive", "native", "nonnative"):
    for p in json.loads((DATA / g / "metadata.json").read_text())["photos"]:
        meta[p["path"]] = p

model = timm.create_model("tf_efficientnetv2_b0", num_classes=len(classes))
model.load_state_dict(torch.load(OUT / "model.pt", map_location="cpu"))
model.eval()

SIZE, MEAN, STD = 224, (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
tf = T.Compose([T.Resize(int(SIZE / 0.875)), T.CenterCrop(SIZE), T.ToTensor(), T.Normalize(MEAN, STD)])

rows = []
with torch.no_grad():
    paths = split["test"]
    for i in range(0, len(paths), 64):
        batch = paths[i:i + 64]
        x = torch.stack([tf(Image.open(DATA / p).convert("RGB")) for p in batch])
        prob = model(x).softmax(1)
        top = prob.topk(3, 1)
        for p, vals, ids in zip(batch, top.values, top.indices):
            rows.append({"path": p, "true": idx[meta[p]["cls"]], "pred": ids.tolist(), "conf": vals.tolist(), "ma": meta[p]["ma"]})

def acc(rs, k=1):
    return sum(r["true"] in r["pred"][:k] for r in rs) / max(1, len(rs))

group_of = [c["group"] for c in classes]
report = {
    "test_photos": len(rows),
    "top1": acc(rows), "top3": acc(rows, 3),
    "group_correct": sum(group_of[r["true"]] == group_of[r["pred"][0]] for r in rows) / len(rows),
    "massachusetts_photos": {"n": sum(r["ma"] for r in rows), "top1": acc([r for r in rows if r["ma"]])},
    "by_group": {}, "by_species": {}, "confident": {}, "mixups": [],
}
for g in ("invasive", "native", "nonnative"):
    rs = [r for r in rows if group_of[r["true"]] == g]
    report["by_group"][g] = {"n": len(rs), "top1": acc(rs), "top3": acc(rs, 3)}
    # Invasives: how often an invasive plant is flagged as *some* invasive species
    report["by_group"][g]["flagged_as_group"] = sum(group_of[r["pred"][0]] == g for r in rs) / len(rs)
per = defaultdict(list)
for r in rows:
    per[r["true"]].append(r)
for i, rs in per.items():
    report["by_species"][classes[i]["common"]] = round(acc(rs), 3)
for th in (0.5, 0.7):
    sure = [r for r in rows if r["conf"][0] >= th]
    report["confident"][str(th)] = {"share_of_photos": len(sure) / len(rows), "top1": acc(sure)}
mix = Counter((r["true"], r["pred"][0]) for r in rows if r["pred"][0] != r["true"])
report["mixups"] = [f"{classes[a]['common']} -> {classes[b]['common']} ({n})" for (a, b), n in mix.most_common(12)]
(OUT / "report.json").write_text(json.dumps(report, indent=1))

# ---------- export to ONNX for the browser ----------
onnx_path = OUT / "biobloom-plants.onnx"
dummy = torch.randn(1, 3, SIZE, SIZE)
torch.onnx.export(model, dummy, onnx_path, input_names=["image"], output_names=["logits"],
                  dynamic_axes={"image": {0: "batch"}, "logits": {0: "batch"}}, opset_version=17, dynamo=False)
sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
x = torch.stack([tf(Image.open(DATA / p).convert("RGB")) for p in split["test"][:16]])
with torch.no_grad():
    ref = model(x).numpy()
got = sess.run(None, {"image": x.numpy()})[0]
report["onnx_max_diff"] = float(np.abs(ref - got).max())
report["onnx_same_top1"] = bool((ref.argmax(1) == got.argmax(1)).all())
report["onnx_mb"] = round(onnx_path.stat().st_size / 1e6, 1)
(OUT / "report.json").write_text(json.dumps(report, indent=1))
print(json.dumps({k: v for k, v in report.items() if k != "by_species"}, indent=1))
