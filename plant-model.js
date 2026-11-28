/* ============================================================
   BioBloom plant model

   Identifies plants in photos right in the visitor's browser,
   so photos are never uploaded anywhere.

   model/biobloom-plants.onnx  EfficientNetV2-B0, fine-tuned on
                               openly licensed iNaturalist photos
                               of Massachusetts garden plants
   model/labels.json           the plant list, in the model's order

   Usage:  const results = await BioBloomModel.identify(files, onProgress)
   ============================================================ */
(() => {
  const ORT_VERSION = "1.31.1";
  const ORT_BASE = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
  const MODEL_URL = "model/biobloom-plants.onnx";
  const LABELS_URL = "model/labels.json";
  const SIZE = 224;    // the model looks at a 224 × 224 square…
  const RESIZE = 256;  // …cut from the middle of the photo shrunk to 256 px on its short side
  const MEAN = [0.485, 0.456, 0.406];
  const STD = [0.229, 0.224, 0.225];
  const SURE = 0.5;    // below this confidence we show the top guesses instead of one answer

  let ready = null;

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = () => reject(new Error(`Couldn't load ${src}`));
      document.head.append(s);
    });
  }

  // Load ONNX Runtime, the plant list and the model once, then reuse them.
  function load() {
    if (!ready) {
      ready = (async () => {
        if (!window.ort) await loadScript(`${ORT_BASE}ort.wasm.min.js`);
        ort.env.wasm.wasmPaths = ORT_BASE;
        ort.env.wasm.numThreads = 1;
        const [labels, session] = await Promise.all([
          fetch(LABELS_URL).then((r) => {
            if (!r.ok) throw new Error(`Plant list missing (${r.status})`);
            return r.json();
          }),
          ort.InferenceSession.create(MODEL_URL, { executionProviders: ["wasm"], graphOptimizationLevel: "all" }),
        ]);
        return { labels, session };
      })().catch((err) => {
        ready = null; // let the next attempt try again
        throw err;
      });
    }
    return ready;
  }

  // Turn a photo into the model's input: the centre square, plus a mirrored copy.
  // Averaging both views makes answers a little steadier.
  async function toTensor(file) {
    const bmp = await createImageBitmap(file);
    const scale = RESIZE / Math.min(bmp.width, bmp.height);
    const w = Math.round(bmp.width * scale);
    const h = Math.round(bmp.height * scale);
    const canvas = document.createElement("canvas");
    canvas.width = SIZE;
    canvas.height = SIZE;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const plane = SIZE * SIZE;
    const data = new Float32Array(2 * 3 * plane);
    for (let view = 0; view < 2; view++) {
      ctx.setTransform(view ? -1 : 1, 0, 0, 1, view ? SIZE : 0, 0);
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(bmp, (SIZE - w) / 2, (SIZE - h) / 2, w, h);
      const px = ctx.getImageData(0, 0, SIZE, SIZE).data;
      const base = view * 3 * plane;
      for (let i = 0; i < plane; i++) {
        for (let c = 0; c < 3; c++) {
          data[base + c * plane + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
        }
      }
    }
    bmp.close();
    return new ort.Tensor("float32", data, [2, 3, SIZE, SIZE]);
  }

  function softmaxInto(target, logits, offset, n, weight) {
    let max = -Infinity;
    for (let k = 0; k < n; k++) max = Math.max(max, logits[offset + k]);
    let sum = 0;
    const exps = new Float32Array(n);
    for (let k = 0; k < n; k++) sum += exps[k] = Math.exp(logits[offset + k] - max);
    for (let k = 0; k < n; k++) target[k] += (weight * exps[k]) / sum;
  }

  /**
   * Identify each photo. Returns one entry per photo:
   *   { file, top: [{ slug, common, sci, group, prob }, …3], sure }  or  { file, error }
   */
  async function identify(files, onProgress = () => {}) {
    onProgress({ stage: "loading" });
    const { labels, session } = await load();
    const n = labels.length;
    const results = [];
    for (const [index, file] of files.entries()) {
      onProgress({ stage: "identifying", index, total: files.length });
      try {
        const input = await toTensor(file);
        const output = await session.run({ [session.inputNames[0]]: input });
        const logits = output[session.outputNames[0]].data;
        const probs = new Float32Array(n);
        softmaxInto(probs, logits, 0, n, 0.5);
        softmaxInto(probs, logits, n, n, 0.5);
        const top = [...probs.keys()]
          .sort((a, b) => probs[b] - probs[a])
          .slice(0, 3)
          .map((k) => ({ ...labels[k], prob: probs[k] }));
        results.push({ file, top, sure: top[0].prob >= SURE });
      } catch (err) {
        results.push({ file, error: String(err.message || err) });
      }
    }
    onProgress({ stage: "done" });
    return results;
  }

  window.BioBloomModel = { load, identify, SURE };
})();
