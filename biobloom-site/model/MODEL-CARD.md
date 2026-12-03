# BioBloom plant model

A plant identifier that runs in the visitor's browser. Photos are never uploaded.
It recognizes **859 plants found in Massachusetts**: every vascular plant species with 100 or more
research-grade iNaturalist sightings in the state, plus popular garden plants, catnip, garden
catmint and mints. Each plant is labeled **invasive** (Massachusetts Prohibited Plant List),
**native** or **non-native**, with its family, pollinator value and allergy notes.

## How well it works

Tested on 17,405 photos held back from training (99% of them from Massachusetts):

| Measure | Result |
|---|---|
| Right plant on the first guess | **85%** |
| Right plant within its top 3 guesses | **94%** |
| Right group (invasive / native / non-native) | **95%** |
| Confident answers (50%+) | 78% of photos, and **95%** of those are right |
| Very confident answers (70%+) | 62% of photos, and **98%** of those are right |

When the model is less than 50% sure, the site shows **"Not sure yet"** with its best guesses.
Each plant's own test accuracy is stored in `labels.json` (`test_accuracy`); `MODEL-REPORT.md`
lists the hardest plants and most common mix-ups.

## Limits to know about

- **Look-alikes:** closely related species are its main weakness: oaks (pin vs. scarlet),
  goldenrods, Joe-Pye weeds, willows, strawberries, burdocks, plantains and fleabanes.
- **Bare stems and winter twigs** are hard. Japanese knotweed stems without leaves usually come
  back as "Not sure yet" with knotweed among the top guesses. A photo with leaves works much better.
- It only knows these 859 plants. Anything else gets matched to the closest one it knows, usually
  with low confidence.
- It identifies plants. It does **not** diagnose disease or plant health.
- Confirm an invasive identification before removing anything. Giant hogweed sap causes severe
  burns: don't touch it, and report it to the Massachusetts Department of Agricultural Resources.
- Common reed and reed canary grass are on the invasive list, but native forms look very similar.

## How it was made

- **Photos:** 309,240 openly licensed (CC0, CC BY, CC BY-NC) research-grade iNaturalist photos,
  up to 360 per plant, spread across spring, summer, fall and winter. Massachusetts first, then the
  Northeast, then the rest of the US. Photos from the same sighting never appear in both training
  and testing. Photographers are credited in `CREDITS.txt`.
- **Model:** EfficientNetV2-B0 pretrained on ImageNet, fine-tuned for 15 rounds on an RTX 3060.
- **Size:** 7.4 MB, with weights stored as 8-bit integers and calculations at full precision.
  It agrees with the full-size model on 98% of photos.
- **Groups:** invasive status from the Massachusetts Prohibited Plant List (including the
  2025–2026 additions); native or non-native from iNaturalist's Massachusetts checklist, with
  four plants corrected by hand.
- Rebuild it with the `biobloom-trainer` kit.
