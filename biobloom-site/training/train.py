"""Fine-tune EfficientNetV2-B0 on Massachusetts garden plants (CPU).

Data layout:  data/<group>/<class-slug>/<photo-id>.jpg  plus data/<group>/metadata.json
Outputs:      out/model.pt, out/labels.json, out/split.json, out/train_log.jsonl
"""
import io, json, math, os, random, sys, time
from collections import defaultdict
from pathlib import Path

import torch, torch.nn as nn, timm
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms as T

torch.set_num_threads(2)
random.seed(0); torch.manual_seed(0)

ROOT = Path(__file__).parent
DATA = Path(os.environ.get("DATA", ROOT / "data"))
OUT = Path(os.environ.get("OUT", ROOT / "out"))
OUT.mkdir(exist_ok=True)
EPOCHS = int(os.environ.get("EPOCHS", 8))
TRAIN_SIZE, EVAL_SIZE = 192, 224
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)
N_TEST, N_VAL = 25, 12

# ---------- gather photos + metadata ----------
classes, photos = [], []
for group in ("invasive", "native", "nonnative"):
    meta = json.loads((DATA / group / "metadata.json").read_text())
    for c in meta["classes"]:
        if (DATA / group / c["slug"]).is_dir():
            classes.append({k: c[k] for k in ("slug", "common", "sci", "group", "id", "rank")})
    for p in meta["photos"]:
        if (DATA / p["path"]).exists():
            photos.append(p)
classes.sort(key=lambda c: (c["group"], c["common"]))
idx = {c["slug"]: i for i, c in enumerate(classes)}

# ---------- split: test prefers Massachusetts photos ----------
by_cls = defaultdict(list)
for p in photos:
    by_cls[p["cls"]].append(p)
split = {"train": [], "val": [], "test": []}
for cls, items in by_cls.items():
    random.shuffle(items)
    items.sort(key=lambda p: not p["ma"])          # Massachusetts photos first
    test = items[:N_TEST]
    rest = items[N_TEST:]
    random.shuffle(rest)
    split["test"] += test
    split["val"] += rest[:N_VAL]
    split["train"] += rest[N_VAL:]
if (OUT / "split.json").exists():                   # resuming: keep exactly the same held-out photos
    by_path = {p["path"]: p for p in photos}
    split = {k: [by_path[q] for q in v] for k, v in json.loads((OUT / "split.json").read_text()).items()}
(OUT / "split.json").write_text(json.dumps({k: [p["path"] for p in v] for k, v in split.items()}))
(OUT / "labels.json").write_text(json.dumps(classes, indent=1))
print(f"{len(classes)} classes | train {len(split['train'])} val {len(split['val'])} test {len(split['test'])}", flush=True)

# ---------- data ----------
class Photos(Dataset):
    def __init__(self, items, tf):
        self.items, self.tf = items, tf
        self.bytes = [(DATA / p["path"]).read_bytes() for p in items]   # small JPEGs, keep in RAM
    def __len__(self): return len(self.items)
    def __getitem__(self, i):
        img = Image.open(io.BytesIO(self.bytes[i])).convert("RGB")
        return self.tf(img), idx[self.items[i]["cls"]]

train_tf = T.Compose([
    T.RandomResizedCrop(TRAIN_SIZE, scale=(0.3, 1.0)),
    T.RandomHorizontalFlip(),
    T.ColorJitter(0.25, 0.25, 0.2, 0.02),
    T.ToTensor(), T.Normalize(MEAN, STD),
])
eval_tf = T.Compose([T.Resize(int(EVAL_SIZE / 0.875)), T.CenterCrop(EVAL_SIZE), T.ToTensor(), T.Normalize(MEAN, STD)])

train_dl = DataLoader(Photos(split["train"], train_tf), batch_size=32, shuffle=True, num_workers=2,
                      persistent_workers=True, drop_last=True)
val_dl = DataLoader(Photos(split["val"], eval_tf), batch_size=64, num_workers=2)

# ---------- model ----------
model = timm.create_model("tf_efficientnetv2_b0", num_classes=len(classes), drop_rate=0.25, drop_path_rate=0.1)
sd = torch.load(ROOT / "weights/tf_efficientnetv2_b0-c7cc451f.pth", map_location="cpu")
sd = {k: v for k, v in sd.items() if not k.startswith("classifier.")}
print(model.load_state_dict(sd, strict=False), flush=True)

FROZEN = ("conv_stem", "bn1", "blocks.0", "blocks.1", "blocks.2")   # keep early, generic layers fixed
for n, p in model.named_parameters():
    p.requires_grad = not n.startswith(FROZEN)
def set_train_mode():
    model.train()
    for n, m in model.named_modules():                                 # frozen BatchNorms stay in eval mode
        if n.startswith(FROZEN) and isinstance(m, nn.BatchNorm2d):
            m.eval()

head = [p for n, p in model.named_parameters() if p.requires_grad and n.startswith(("classifier", "conv_head", "bn2"))]
body = [p for n, p in model.named_parameters() if p.requires_grad and not n.startswith(("classifier", "conv_head", "bn2"))]
opt = torch.optim.AdamW([{"params": body, "lr": 6e-4}, {"params": head, "lr": 2e-3}], weight_decay=0.02)
steps = EPOCHS * len(train_dl)
warm = len(train_dl) // 2
base = [g["lr"] for g in opt.param_groups]
def set_lr(step):
    f = step / warm if step < warm else 0.5 * (1 + math.cos(math.pi * (step - warm) / (steps - warm)))
    for g, b in zip(opt.param_groups, base):
        g["lr"] = b * max(f, 0.01)
loss_fn = nn.CrossEntropyLoss(label_smoothing=0.1)

def evaluate(dl):
    model.eval(); right = n = 0
    with torch.no_grad():
        for x, y in dl:
            right += (model(x).argmax(1) == y).sum().item(); n += len(y)
    return right / n

# ---------- resumable training ----------
# ckpt.pt holds everything needed to continue (weights, optimizer, position), written every
# CKPT_EVERY batches and at the end of each epoch, so a restart loses at most a few minutes.
CKPT, CKPT_EVERY = OUT / "ckpt.pt", int(os.environ.get("CKPT_EVERY", 60))
best, step, start_epoch, start_batch, rewarm_from = 0.0, 0, 0, 0, None
acc = {"total": 0.0, "correct": 0, "seen": 0, "secs": 0.0}
if CKPT.exists():
    c = torch.load(CKPT, map_location="cpu")
    model.load_state_dict(c["model"]); opt.load_state_dict(c["opt"])
    best, step, start_epoch, start_batch, acc = c["best"], c["step"], c["epoch"], c["batch"], c["acc"]
    print(f"resumed from checkpoint: epoch {start_epoch+1} batch {start_batch}", flush=True)
elif os.environ.get("RESUME_EPOCH"):
    # Only the best weights survive (no optimizer state): continue after that epoch and
    # ramp the learning rate back up over 100 steps while Adam re-learns its statistics.
    start_epoch = int(os.environ["RESUME_EPOCH"])
    model.load_state_dict(torch.load(OUT / "model.pt", map_location="cpu"))
    step = rewarm_from = start_epoch * len(train_dl)
    best = max(json.loads(l)["val_acc"] for l in open(OUT / "train_log.jsonl") if l.strip())
    print(f"resumed weights after epoch {start_epoch} (best val {best})", flush=True)

def save_ckpt(epoch, batch):
    tmp = CKPT.with_suffix(".tmp")
    torch.save({"model": model.state_dict(), "opt": opt.state_dict(), "best": best, "step": step,
                "epoch": epoch, "batch": batch, "acc": acc}, tmp)
    tmp.replace(CKPT)

log = open(OUT / "train_log.jsonl", "a")
for epoch in range(start_epoch, EPOCHS):
    set_train_mode(); t0 = time.time() - acc["secs"]
    todo = len(train_dl) - (start_batch if epoch == start_epoch else 0)   # a resumed epoch runs only its remaining batches
    done_before = len(train_dl) - todo
    for j, (x, y) in enumerate(train_dl):
        if j >= todo: break
        i = done_before + j
        set_lr(step)
        if rewarm_from is not None and step - rewarm_from < 100:
            for g in opt.param_groups: g["lr"] *= (step - rewarm_from + 1) / 100
        step += 1
        out = model(x); loss = loss_fn(out, y)
        opt.zero_grad(); loss.backward(); opt.step()
        acc["total"] += loss.item() * len(y); acc["correct"] += (out.argmax(1) == y).sum().item(); acc["seen"] += len(y)
        acc["secs"] = time.time() - t0
        if i % 50 == 0:
            print(f"epoch {epoch+1} batch {i}/{len(train_dl)} loss {acc['total']/acc['seen']:.3f} "
                  f"acc {acc['correct']/acc['seen']:.3f}", flush=True)
        if (i + 1) % CKPT_EVERY == 0 and i + 1 < len(train_dl):
            save_ckpt(epoch, i + 1)
    val = evaluate(val_dl)
    rec = {"epoch": epoch + 1, "train_loss": round(acc["total"] / acc["seen"], 4),
           "train_acc": round(acc["correct"] / acc["seen"], 4), "val_acc": round(val, 4),
           "minutes": round(acc["secs"] / 60, 1)}
    log.write(json.dumps(rec) + "\n"); log.flush(); print(rec, flush=True)
    if val >= best:
        best = val
        torch.save(model.state_dict(), OUT / "model.pt")
    acc = {"total": 0.0, "correct": 0, "seen": 0, "secs": 0.0}
    save_ckpt(epoch + 1, 0)
print(f"DONE best val {best:.4f}", flush=True)
