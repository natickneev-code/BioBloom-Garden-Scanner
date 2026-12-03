/* ============================================================
   BioBloom: collect training photos from iNaturalist

   How to run: open https://api.inaturalist.org/v1/ in Chrome,
   open DevTools (F12) → Console, paste this whole file, press
   Enter. Progress shows in the console. When it finishes it
   downloads three archives: biobloom-invasive.tar,
   biobloom-native.tar and biobloom-nonnative.tar.

   It takes up to 150 openly licensed photos per plant
   (CC0, CC BY, CC BY-NC), Massachusetts first, then the rest of
   the US, then anywhere. Photos are shrunk to 320 px. Each
   archive includes metadata.json with every photo's license
   and photographer credit.
   ============================================================ */

const SPECIES = [
  // [group, common name, scientific name as used on iNaturalist]
  ["invasive", "Japanese knotweed", "Reynoutria japonica"], ["invasive", "Japanese barberry", "Berberis thunbergii"],
  ["invasive", "Burning bush", "Euonymus alatus"], ["invasive", "Multiflora rose", "Rosa multiflora"],
  ["invasive", "Oriental bittersweet", "Celastrus orbiculatus"], ["invasive", "Garlic mustard", "Alliaria petiolata"],
  ["invasive", "Norway maple", "Acer platanoides"], ["invasive", "Autumn olive", "Elaeagnus umbellata"],
  ["invasive", "Japanese honeysuckle", "Lonicera japonica"], ["invasive", "Morrow's honeysuckle", "Lonicera morrowii"],
  ["invasive", "Glossy buckthorn", "Frangula alnus"], ["invasive", "Common buckthorn", "Rhamnus cathartica"],
  ["invasive", "Black swallow-wort", "Vincetoxicum nigrum"], ["invasive", "Purple loosestrife", "Lythrum salicaria"],
  ["invasive", "Japanese stiltgrass", "Microstegium vimineum"], ["invasive", "Goutweed", "Aegopodium podagraria"],
  ["invasive", "Lesser celandine", "Ficaria verna"], ["invasive", "Yellow iris", "Iris pseudacorus"],
  ["invasive", "Tree-of-heaven", "Ailanthus altissima"], ["invasive", "Black locust", "Robinia pseudoacacia"],
  ["invasive", "Porcelain-berry", "Ampelopsis glandulosa"], ["invasive", "Mile-a-minute vine", "Persicaria perfoliata"],
  ["invasive", "Dame's rocket", "Hesperis matronalis"], ["invasive", "Creeping Jenny", "Lysimachia nummularia"],
  ["invasive", "Spotted knapweed", "Centaurea stoebe"], ["invasive", "Callery pear", "Pyrus calleryana"],
  ["invasive", "Wineberry", "Rubus phoenicolasius"], ["invasive", "Cypress spurge", "Euphorbia cyparissias"],
  ["invasive", "Coltsfoot", "Tussilago farfara"], ["invasive", "Giant hogweed", "Heracleum mantegazzianum"],
  ["invasive", "Wild chervil", "Anthriscus sylvestris"], ["invasive", "Chinese silvergrass", "Miscanthus sinensis"],
  ["invasive", "Japanese hop", "Humulus scandens"],
  ["native", "Butterfly weed", "Asclepias tuberosa"], ["native", "Swamp milkweed", "Asclepias incarnata"],
  ["native", "Common milkweed", "Asclepias syriaca"], ["native", "New England aster", "Symphyotrichum novae-angliae"],
  ["native", "Bee balm", "Monarda didyma"], ["native", "Cardinal flower", "Lobelia cardinalis"],
  ["native", "Great blue lobelia", "Lobelia siphilitica"], ["native", "Blue wild indigo", "Baptisia australis"],
  ["native", "Fall phlox", "Phlox paniculata"], ["native", "Moss phlox", "Phlox subulata"],
  ["native", "Foxglove beardtongue", "Penstemon digitalis"], ["native", "Spotted Joe-Pye weed", "Eutrochium maculatum"],
  ["native", "Northern blue flag", "Iris versicolor"], ["native", "Obedient plant", "Physostegia virginiana"],
  ["native", "Wrinkle-leaved goldenrod", "Solidago rugosa"], ["native", "Dense blazing star", "Liatris spicata"],
  ["native", "False sunflower", "Heliopsis helianthoides"], ["native", "Red columbine", "Aquilegia canadensis"],
  ["native", "Bloodroot", "Sanguinaria canadensis"], ["native", "Culver's root", "Veronicastrum virginicum"],
  ["native", "Mountain mint", "Pycnanthemum muticum"], ["native", "Highbush blueberry", "Vaccinium corymbosum"],
  ["native", "Buttonbush", "Cephalanthus occidentalis"], ["native", "Sweet pepperbush", "Clethra alnifolia"],
  ["native", "Ninebark", "Physocarpus opulifolius"], ["native", "Arrowwood viburnum", "Viburnum dentatum"],
  ["native", "Mountain laurel", "Kalmia latifolia"], ["native", "Winterberry", "Ilex verticillata"],
  ["native", "Staghorn sumac", "Rhus typhina"], ["native", "Red maple", "Acer rubrum"],
  ["native", "Flowering dogwood", "Cornus florida"], ["native", "Witch-hazel", "Hamamelis virginiana"],
  ["native", "Switchgrass", "Panicum virgatum"],
  ["nonnative", "Dandelion", "Taraxacum officinale"], ["nonnative", "White clover", "Trifolium repens"],
  ["nonnative", "Red clover", "Trifolium pratense"], ["nonnative", "Woodland sage", "Salvia nemorosa"],
  ["nonnative", "Chives", "Allium schoenoprasum"], ["nonnative", "Catmint", "Nepeta"],
  ["nonnative", "Borage", "Borago officinalis"], ["nonnative", "Purple coneflower", "Echinacea purpurea"],
  ["nonnative", "Anise hyssop", "Agastache foeniculum"], ["nonnative", "Lavender", "Lavandula angustifolia"],
  ["nonnative", "Oregano", "Origanum vulgare"], ["nonnative", "Calendula", "Calendula officinalis"],
  ["nonnative", "Garden cosmos", "Cosmos bipinnatus"], ["nonnative", "Common sunflower", "Helianthus annuus"],
  ["nonnative", "Stonecrop", "Hylotelephium"], ["nonnative", "Apple and crabapple", "Malus"],
  ["nonnative", "Queen Anne's lace", "Daucus carota"], ["nonnative", "Panicle hydrangea", "Hydrangea paniculata"],
];

(async () => {
  const TARGET = 150;
  const MASSACHUSETTS = 2, UNITED_STATES = 1;   // iNaturalist place IDs
  const LICENSES = ["cc0", "cc-by", "cc-by-nc"];
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

  // iNaturalist asks for at most about one API request per second.
  let lastCall = 0;
  async function api(path) {
    for (let attempt = 0; attempt < 5; attempt++) {
      await sleep(Math.max(0, lastCall + 1100 - Date.now()));
      lastCall = Date.now();
      try {
        const r = await fetch(`https://api.inaturalist.org/v1/${path}`);
        if (r.status === 429) { await sleep(15000); continue; }
        if (r.ok) return await r.json();
      } catch { /* retry */ }
      await sleep(4000);
    }
    console.warn("Gave up on", path);
    return null;
  }

  console.log("1/4 Looking up plants…");
  const classes = [];
  for (const [group, common, sci] of SPECIES) {
    const j = await api(`taxa?q=${encodeURIComponent(sci)}&is_active=true&per_page=15`);
    const t = j?.results.find((x) => x.name.toLowerCase() === sci.toLowerCase() && x.iconic_taxon_name === "Plantae");
    if (t) classes.push({ group, common, sci, id: t.id, rank: t.rank, slug: slug(common), count: 0, ma: 0 });
    else console.warn("Not found on iNaturalist:", sci);
  }

  console.log("2/4 Choosing photos…");
  const items = [];
  for (const c of classes) {
    const seen = new Set();
    const passes = [`place_id=${MASSACHUSETTS}&quality_grade=research`, `place_id=${UNITED_STATES}&quality_grade=research`, "quality_grade=research"];
    if (c.group === "nonnative") passes.push("quality_grade=casual&captive=true"); // garden plants are often marked "cultivated"
    for (const [pass, filter] of passes.entries()) {
      if (seen.size >= TARGET) break;
      const j = await api(`observations?taxon_id=${c.id}&${filter}&photos=true&photo_license=${LICENSES.join(",")}&per_page=200`);
      for (const o of j?.results || []) {
        if (seen.size >= TARGET) break;
        const ph = o.photos?.[0];
        if (!ph?.url || seen.has(o.id) || !LICENSES.includes(ph.license_code)) continue;
        seen.add(o.id);
        items.push({ cls: c.slug, group: c.group, obs: o.id, photo: ph.id, url: ph.url.replace("/square.", "/medium."),
          license: ph.license_code, attribution: ph.attribution, ma: pass === 0, pass });
        if (pass === 0) c.ma++;
      }
    }
    c.count = seen.size;
    console.log(`  ${c.common}: ${c.count} photos (${c.ma} from Massachusetts)`);
  }

  console.log(`3/4 Downloading ${items.length} photos…`);
  const files = { invasive: [], native: [], nonnative: [] };
  const meta = { invasive: [], native: [], nonnative: [] };
  let next = 0, done = 0;
  async function worker() {
    while (next < items.length) {
      const it = items[next++];
      try {
        const r = await fetch(it.url);
        const bmp = await createImageBitmap(await r.blob());
        const s = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
        const cv = new OffscreenCanvas(Math.round(bmp.width * s), Math.round(bmp.height * s));
        cv.getContext("2d").drawImage(bmp, 0, 0, cv.width, cv.height);
        bmp.close();
        const jpg = new Uint8Array(await (await cv.convertToBlob({ type: "image/jpeg", quality: 0.85 })).arrayBuffer());
        const path = `${it.group}/${it.cls}/${it.photo}.jpg`;
        files[it.group].push({ path, data: jpg });
        meta[it.group].push({ path, cls: it.cls, obs: it.obs, photo: it.photo, license: it.license, attribution: it.attribution, ma: it.ma, pass: it.pass });
      } catch (e) { console.warn("Skipped photo", it.photo, e); }
      if (++done % 500 === 0) console.log(`  ${done} / ${items.length}`);
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker));

  console.log("4/4 Packing archives…");
  const enc = new TextEncoder();
  function tarHeader(name, size) {
    const h = new Uint8Array(512);
    const put = (str, off, len) => h.set(enc.encode(str).subarray(0, len), off);
    put(name, 0, 100); put("0000644\0", 100, 8); put("0000000\0", 108, 8); put("0000000\0", 116, 8);
    put(size.toString(8).padStart(11, "0") + "\0", 124, 12);
    put(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136, 12);
    put("        ", 148, 8); put("0", 156, 1); put("ustar\0", 257, 6); put("00", 263, 2);
    let sum = 0; for (const b of h) sum += b;
    put(sum.toString(8).padStart(6, "0") + "\0 ", 148, 8);
    return h;
  }
  for (const group of Object.keys(files)) {
    const entries = [...files[group], {
      path: `${group}/metadata.json`,
      data: enc.encode(JSON.stringify({ classes: classes.filter((c) => c.group === group), photos: meta[group] })),
    }];
    const parts = [];
    for (const e of entries) {
      parts.push(tarHeader(e.path, e.data.length), e.data);
      const pad = (512 - (e.data.length % 512)) % 512;
      if (pad) parts.push(new Uint8Array(pad));
    }
    parts.push(new Uint8Array(1024));
    const a = Object.assign(document.createElement("a"), {
      href: URL.createObjectURL(new Blob(parts, { type: "application/x-tar" })),
      download: `biobloom-${group}.tar`,
    });
    document.body.append(a); a.click(); a.remove();
    await sleep(2000);
  }
  console.log("Done! Check your Downloads folder.");
})();
