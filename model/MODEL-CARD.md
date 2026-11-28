# BioBloom plant model

A plant identifier that runs in the visitor's browser. Photos are never uploaded.
It recognizes **84 plants commonly found in Massachusetts gardens and yards** and sorts each one as
**invasive**, **native**, or **pollinator-friendly non-native**.

## How well it works

It was tested on 2,100 photos held back from training (25 per plant, 95% of them taken in Massachusetts).

| Measure | Result |
|---|---|
| Right plant on the first guess | **82%** |
| Right plant within its top 3 guesses | **91%** |
| Right group (invasive / native / non-native) | **90%** |
| Photos where it is confident (50% or more) | 70% of photos, and **96%** of those are right |
| Photos where it is very confident (70% or more) | 55% of photos, and **98%** of those are right |

By group, first-guess accuracy is 80% for invasive plants, 83% for native plants and 83% for non-native plants.

When the model is less than 50% sure, the site shows **"Not sure yet"** with its best guess and suggests a closer photo instead of a name.

**Most reliable** (96–100%): cardinal flower, red columbine, mountain laurel, giant hogweed, wild chervil,
New England aster, moss phlox, northern blue flag, bloodroot, anise hyssop, calendula, garden cosmos.

**Least reliable** (48–68%): apple/crabapple, Japanese honeysuckle, tree-of-heaven, multiflora rose,
autumn olive, Chinese silvergrass, flowering dogwood, Japanese knotweed, purple loosestrife,
wrinkle-leaved goldenrod. These are mostly shrubs, vines and trees that look alike when they aren't flowering.

**Common mix-ups:** Chinese silvergrass ↔ switchgrass, purple loosestrife ↔ woodland sage,
glossy buckthorn ↔ Morrow's honeysuckle, multiflora rose ↔ wineberry, false sunflower ↔ common sunflower.

## Limits to know about

- It only knows these 84 plants. A plant outside the list gets matched to the closest one it knows, usually with low confidence.
- It identifies plants. It does **not** diagnose disease or plant health.
- It works best on one plant per photo, close up, with leaves or flowers clearly visible. Wide shots of a whole bed and young plants without flowers are harder.
- Always confirm an invasive identification before removing anything. Giant hogweed sap can cause severe burns, so don't touch it. Report it to the Massachusetts Department of Agricultural Resources instead.

## The 84 plants

**Invasive (33):** autumn olive, black locust, black swallow-wort, burning bush, Callery pear, Chinese silvergrass,
coltsfoot, common buckthorn, creeping Jenny, cypress spurge, dame's rocket, garlic mustard, giant hogweed,
glossy buckthorn, goutweed, Japanese barberry, Japanese honeysuckle, Japanese hop, Japanese knotweed,
Japanese stiltgrass, lesser celandine, mile-a-minute vine, Morrow's honeysuckle, multiflora rose, Norway maple,
Oriental bittersweet, porcelain-berry, purple loosestrife, spotted knapweed, tree-of-heaven, wild chervil,
wineberry, yellow iris.

**Native (33):** arrowwood viburnum, bee balm, bloodroot, blue wild indigo, butterfly weed, buttonbush,
cardinal flower, common milkweed, Culver's root, dense blazing star, fall phlox, false sunflower, flowering dogwood,
foxglove beardtongue, great blue lobelia, highbush blueberry, moss phlox, mountain laurel, mountain mint,
New England aster, ninebark, northern blue flag, obedient plant, red columbine, red maple, spotted Joe-Pye weed,
staghorn sumac, swamp milkweed, sweet pepperbush, switchgrass, winterberry, witch-hazel, wrinkle-leaved goldenrod.

**Pollinator-friendly non-native (18):** anise hyssop, apple and crabapple, borage, calendula, catmint, chives,
common sunflower, dandelion, garden cosmos, lavender, oregano, panicle hydrangea, purple coneflower,
Queen Anne's lace, red clover, stonecrop, white clover, woodland sage.

Invasive status follows the Massachusetts Prohibited Plant List and the Massachusetts Invasive Plant Advisory Group.

## How it was made

- **Photos:** 12,600 research-grade, openly licensed photos from iNaturalist (150 per plant). 86% are from
  Massachusetts. Where a plant had too few, the rest came from elsewhere in the U.S. Split into 9,492 for training, 1,008 for checking progress, and 2,100 for the final test.
  Photographers are credited in `CREDITS.txt`.
- **Model:** EfficientNetV2-B0 pretrained on ImageNet, then fine-tuned for 8 rounds on these photos.
- **Size:** weights stored as 8-bit integers (6.4 MB instead of 24 MB) with calculations kept at full precision.
  Accuracy is unchanged (82.0% compressed vs. 82.2% full size).
- **In the browser:** ONNX Runtime Web. Each photo is checked twice (as-is and mirrored) and the answers averaged.

The scripts to rebuild it are in the `training/` folder.
