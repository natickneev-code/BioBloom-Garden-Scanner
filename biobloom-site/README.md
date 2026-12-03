# BioBloom Garden Scanner (with plant model)

A seven-screen garden app (Overview, Garden scan, Plant insights, Action plan, Neighborhood,
Local places, Sign in). It's a static site: HTML, CSS, JavaScript and a plant-identification
model that runs in the visitor's browser.

- `index.html`, `styles.css`, `script.js`: the site
- `plant-model.js`: loads the model and identifies photos (uses ONNX Runtime Web from the jsDelivr CDN)
- `model/`: the model (`biobloom-plants.onnx`, 6.4 MB), its plant list, `MODEL-CARD.md` (accuracy and limits)
  and `CREDITS.txt` (photographers)
- `training/`: the scripts used to collect photos, train, test and compress the model (not deployed)

## Deploy to the existing Vercel project

You need Node.js installed (nodejs.org). Then, in a terminal:

```
cd path/to/biobloom-v3
npx vercel --prod
```

The first time, it asks you to sign in and a few questions. Answer **Y** to "Link to existing project?",
then enter **biobloom-garden-scanner**. It deploys to https://biobloom-garden-scanner.vercel.app.

## Try it locally

The model can't load from a file opened by double-clicking. Serve the folder instead, for example:

```
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Updating the plant model

The `biobloom-trainer` kit trains a bigger model (850+ Massachusetts plants, photos from every season)
on a PC with an NVIDIA graphics card. When it finishes, copy these files from its `output\model`
folder into this site's `model` folder, replacing the old ones:

- `biobloom-plants.onnx`, `labels.json` (the model and its plant list)
- `CREDITS.txt`, `MODEL-REPORT.md` (photo credits and test results)

The site reads each plant's group, family, pollinator value and allergy notes from `labels.json`,
so nothing else needs to change. It also still works with the original 84-plant model.

