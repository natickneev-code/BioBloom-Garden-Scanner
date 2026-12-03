# BioBloom plant model: test report

859 plants, tested on 17,405 photos the model never saw during training (17,279 of them from Massachusetts).

| Measure | Result |
|---|---|
| Right plant on the first guess | **85%** |
| Right plant within the top 3 guesses | **94%** |
| Right group (invasive / native / non-native) | **95%** |
| Massachusetts photos, first guess | 85% |
| Confident (50%+) | 78% of photos, 95% of those right |
| Very confident (70%+) | 62% of photos, 98% of those right |
| 8-bit model agrees with full precision | 98% |

## Hardest plants

Rusty willow (24%), Pin oak (33%), Spotted Joe-Pye weed (33%), Thicket creeper (35%), Butternut (40%), Giant goldenrod (40%), American plantain (45%), Carolina rose (45%), Common hackberry (45%), Pitch pine (45%), Smooth sumac (45%), Annual fleabane (48%), Rough cocklebur (48%), Black willow (50%), Honey locust (50%), Lesser burdock (50%), Philadelphia fleabane (50%), Woodland strawberry (50%), Chinese silvergrass (52%), Lowbush blueberry (52%)

## Most common mix-ups

- Rough cocklebur → Beach cocklebur (11)
- Pin oak → Scarlet oak (10)
- Woodland strawberry → Virginia strawberry (9)
- Giant goldenrod → Canada goldenrod (8)
- Greater burdock → Lesser burdock (8)
- Spotted Joe-Pye weed → Hollow joe-pye weed (8)
- American plantain → Greater plantain (7)
- Thicket creeper → Virginia creeper (7)
- Carolina rose → Virginian rose (6)
- Annual fleabane → Daisy fleabane (5)
- Chives → Wild garlic (5)
- Meadow buttercup → Bulbous buttercup (5)
- Norway spruce → Red spruce (5)
- Pale smartweed → Far Eastern smartweed (5)
- Philadelphia fleabane → Robin's-plantain (5)

Model file: 7.4 MB. Full numbers are in report.json; the plant list is plant-list.csv.