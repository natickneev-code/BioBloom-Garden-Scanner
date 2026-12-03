/* ============================================================
   BioBloom: app script

   Every screen is drawn from the sample data in the first part
   of this file. When a real backend exists, swap in real results
   and call the matching render function again.

   Pages live in index.html as <section data-page="...">. The
   address bar decides which one shows: #overview, #scan,
   #insights, #insights/<plant-id>, #plan, #neighborhood,
   #places and #login.
   ============================================================ */

/* ================= SAMPLE DATA ================= */

const garden = {
  owner: "Alex",
  lastScanned: "June 12, 2025",
  score: 82,
  scoreHeadline: "A healthy, diverse habitat",
  stats: [
    { label: "Garden health",   value: 82, note: "6 points this month",      trend: "up", icon: "heart",      tone: "green" },
    { label: "Plant species",   value: 24, note: "18 native · 6 introduced",              icon: "flower",     tone: "blue"  },
    { label: "Pollinators",     value: 12, note: "4 species expected today",              icon: "pollinator", tone: "amber" },
    { label: "Needs attention", value: 3,  note: "1 high priority",                       icon: "alert",      tone: "red"   },
  ],
  breakdown: [
    { label: "Plant health",       value: 88 },
    { label: "Native diversity",   value: 74 },
    { label: "Pollinator support", value: 86 },
    { label: "Safety",             value: 91 },
  ],
  attention: [
    { plant: "knotweed", name: "Japanese knotweed", tag: "Remove",   tone: "red",   detail: "Invasive · northeast border" },
    { plant: "tomato",   name: "Tomato plant",      tag: "Check",    tone: "amber", detail: "Possible early blight" },
    { plant: "ragweed",  name: "Common ragweed",    tag: "Allergen", tone: "amber", detail: "Matches your pollen sensitivity" },
  ],
};

/* One sidebar tip per season (months are 0 = January … 11 = December). */
const seasonalTips = [
  { months: [11, 0, 1], title: "Winter tip",       text: "Leave hollow plant stems standing. Native bees shelter inside them until spring." },
  { months: [2, 3, 4],  title: "Spring tip",       text: "Hold off clearing old stems until nights stay mild, so overwintering bees can emerge." },
  { months: [5, 6],     title: "Early summer tip", text: "Leave seed heads in place to feed local birds." },
  { months: [7, 8],     title: "Late summer tip",  text: "Set out a shallow dish of water with pebbles so bees can drink safely." },
  { months: [9, 10],    title: "Autumn tip",       text: "Leave fallen leaves under shrubs. They shelter overwintering insects." },
];

/* Garden scan */
const scanChecks = [
  ["Plant identification", "Massachusetts plants and garden favorites"],
  ["Invasive species", "MA Prohibited Plant List"],
  ["Native or not", "Native to Massachusetts?"],
  ["Pollinator value", "Who it feeds"],
  ["Allergy safety", "Matched to your profile"],
  ["Next steps", "What to keep, add or remove"],
];
const allergyOptions = ["Bee stings", "Wasp stings", "Pollen", "Grass", "Mold"];
const allergyWarnings = {
  "Bee stings": "Attracts bees",
  "Wasp stings": "Attracts wasps",
  Pollen: "Pollen warning",
  Grass: "Grass pollen",
  Mold: "Mold risk",
};

/* What BioBloom says about plants the model identifies, by group.
   Cards are [what to show, pill text, pill color]. */
const GROUP_INFO = {
  invasive: {
    status: "Invasive", tone: "red",
    statusCard: ["On the MA Prohibited Plant List", "Remove", "red"],
    pollinators: ["Crowds out native habitat", "Low", "blue"],
    steps: [
      "Don’t plant, share, or compost it: it’s on the Massachusetts Prohibited Plant List",
      "Remove it before it sets seed and bag the debris for the trash",
      "Replace it with a native plant from your action plan",
    ],
  },
  native: {
    status: "Native", tone: "green",
    statusCard: ["Native to Massachusetts", "Keep", "green"],
    pollinators: ["Supports native pollinators", "High", "blue"],
    steps: [
      "Keep it: native plants feed local pollinators and wildlife",
      "Leave stems and seed heads standing through winter",
      "Plant more of it so pollinators can find a bigger patch",
    ],
  },
  nonnative: {
    status: "Non-native", tone: "blue",
    statusCard: ["Non-native, not invasive", "Fine to keep", "green"],
    pollinators: ["Some insect value", "Some", "blue"],
    steps: [
      "Fine to keep: it isn’t native, but it isn’t invasive in Massachusetts",
      "Plant natives nearby to give local insects more to eat",
      "Watch that it doesn’t spread beyond where you planted it",
    ],
  },
  friendly: {  // non-native garden plants known to feed pollinators
    status: "Pollinator-friendly", tone: "blue",
    statusCard: ["Non-native, not invasive", "Fine to keep", "green"],
    pollinators: ["Feeds pollinators", "Good", "blue"],
    steps: [
      "Fine to keep: it isn’t native, but it feeds pollinators and isn’t invasive here",
      "Pair it with native plants that bloom at the same time",
      "Skip pesticides on it so visiting bees stay safe",
    ],
  },
  unknown: {  // iNaturalist doesn't say whether it's native to Massachusetts
    status: "Origin unclear", tone: "amber",
    statusCard: ["Native status not confirmed", "Check", "amber"],
    pollinators: ["Varies", "Some", "blue"],
    steps: [
      "Look it up in a Massachusetts plant guide before deciding to keep or remove it",
      "Watch whether it spreads quickly or crowds out other plants",
      "Plant natives nearby to give local insects more to eat",
    ],
  },
};

/* What the plant list says about one plant. Newer plant lists carry per-plant pollinator and allergy
   details; the first model's list didn't, so fall back to the group defaults for it. */
const POLLINATOR_TONE = { Good: "blue", Some: "blue", Low: "neutral" };
function plantInfo(label) {
  const hasDetails = "pollinator" in label;
  const friendly = label.group === "nonnative" && (label.pollinator_friendly ?? !hasDetails);
  const info = GROUP_INFO[friendly ? "friendly" : label.group] || GROUP_INFO.unknown;
  const pollinators = hasDetails
    ? [label.pollinator[0], label.pollinator[1], POLLINATOR_TONE[label.pollinator[1]] || "blue"]
    : info.pollinators;
  const triggers = hasDetails ? label.allergy || [] : triggersFor(label.slug, label.group);
  const steps = SPECIES_NOTES[label.slug] || (label.note ? [label.note, ...info.steps.slice(0, 2)] : info.steps);
  const family = label.family ? `${label.family}${label.family_common ? ` (${label.family_common})` : ""}` : "";
  return { info, pollinators, triggers, steps, family };
}

/* Plant-specific advice that replaces the group's steps. Keys are plant-list slugs. */
const SPECIES_NOTES = {
  "giant-hogweed": [
    "Don’t touch it: its sap can cause severe burns on skin exposed to sunlight",
    "Several harmless plants look alike, so get it confirmed and report it to MDAR",
    "Keep children and pets away until a professional removes it",
  ],
  "japanese-knotweed": [
    "Don’t compost stems or roots: even small root pieces regrow",
    "Bag cut growth for the trash",
    "Ask a local invasive-plant program about removing the root system",
  ],
  "black-swallow-wort": [
    "Remove it: monarchs lay eggs on it, but their caterpillars can’t survive on it",
    "Dig out the root crown and bag seed pods before they split open",
    "Plant common or swamp milkweed nearby instead",
  ],
  "cypress-spurge": [
    "Wear gloves: its milky sap can irritate skin",
    "Remove it before it sets seed and bag the debris for the trash",
    "Replace it with a native plant from your action plan",
  ],
  "common-milkweed": [
    "Keep it: monarch caterpillars depend on milkweed",
    "Leave the seed pods to open in fall",
    "Let it spread in a sunny corner where it has room",
  ],
  dandelion: [
    "Leave some in spring: they’re early food for bees",
    "Mow high and less often so they can bloom",
    "Add native spring bloomers such as red columbine nearby",
  ],
};

/* Allergy-profile options each plant can set off: pollinator plants draw bees,
   grasses and maples shed pollen, and a few flowers are wasp favorites. */
const GRASSES = new Set(["switchgrass", "chinese-silvergrass", "japanese-stiltgrass"]);
const WIND_POLLEN = new Set(["red-maple", "norway-maple"]);
const BEE_INVASIVES = new Set(["purple-loosestrife", "japanese-knotweed", "black-locust", "multiflora-rose", "japanese-honeysuckle", "dame-s-rocket", "spotted-knapweed", "callery-pear", "autumn-olive"]);
const WASP_MAGNETS = new Set(["wrinkle-leaved-goldenrod", "mountain-mint", "queen-anne-s-lace", "wild-chervil", "japanese-knotweed"]);
function triggersFor(slug, group) {
  const t = [];
  if (GRASSES.has(slug)) t.push("Grass", "Pollen");
  else if (WIND_POLLEN.has(slug)) t.push("Pollen");
  else if (group !== "invasive" || BEE_INVASIVES.has(slug)) t.push("Bee stings");
  if (WASP_MAGNETS.has(slug)) t.push("Wasp stings");
  return t;
}

/* Plant insights: results of the latest scan. This sample is replaced by
   real results after a scan. health / pollinators = [what to show, pill text, pill color];
   triggers = allergy-profile options this plant can set off */
let scanResult = {
  date: "June 12",
  title: "We found 9 plant species",
  lead: "Most are thriving, with two items that need your attention.",
  more: 5,
  summary: [
    { tone: "green", icon: "check",      title: "7 healthy",           note: "No action needed" },
    { tone: "amber", icon: "alert",      title: "1 needs care",        note: "Early blight signs" },
    { tone: "red",   icon: "x",          title: "1 invasive",          note: "Removal advised" },
    { tone: "blue",  icon: "pollinator", title: "6 pollinator plants", note: "Strong habitat value" },
  ],
  plants: [
    {
      id: "bergamot", name: "Wild bergamot", latin: "Monarda fistulosa",
      status: "Healthy", tone: "green", match: 98, where: "Back garden · sunny bed",
      health: ["Thriving", "Excellent", "green"],
      pollinators: ["Bees · butterflies", "High", "blue"],
      triggers: ["Bee stings"],
      steps: [
        "Water deeply once a week during dry spells",
        "Leave flower heads through autumn for birds",
        "Divide every 2–3 years to encourage healthy growth",
      ],
    },
    {
      id: "tomato", name: "Tomato plant", latin: "Solanum lycopersicum",
      status: "Needs care", tone: "amber", match: 96, where: "Vegetable bed · south fence",
      health: ["Early blight signs", "Act soon", "amber"],
      pollinators: ["Bumblebees", "Medium", "blue"],
      triggers: [],
      steps: [
        "Remove affected lower leaves",
        "Water at soil level in the morning",
        "Improve airflow around neighboring plants",
      ],
    },
    {
      id: "knotweed", name: "Japanese knotweed", latin: "Reynoutria japonica",
      status: "Invasive", tone: "red", match: 94, where: "Front garden · northeast border",
      health: ["Aggressive growth", "Act soon", "amber"],
      pollinators: ["Low local value", "Low", "blue"],
      triggers: ["Bee stings", "Wasp stings"],
      steps: [
        "Do not compost stems or roots",
        "Bag cut growth for the trash, since tiny root pieces regrow",
        "Get local removal advice and check the area monthly",
      ],
    },
    {
      id: "ragweed", name: "Common ragweed", latin: "Ambrosia artemisiifolia",
      status: "Allergen", tone: "amber", match: 91, where: "Side yard · path edge",
      health: ["Spreading", "Act soon", "amber"],
      pollinators: ["Wind-pollinated", "Low", "blue"],
      triggers: ["Pollen"],
      steps: [
        "Pull it before it flowers in late summer",
        "Wear gloves and a mask while removing it",
        "Replace it with a native aster to feed fall pollinators",
      ],
    },
  ],
};

/* Action plan */
const defaultTasks = [
  { title: "Treat early blight", detail: "Tomato plant · 15 min",    when: "Today",     urgent: true,  done: false },
  { title: "Water deeply",       detail: "Wild bergamot · 10 min",   when: "Wednesday", urgent: false, done: false },
  { title: "Monitor regrowth",   detail: "Northeast border · 5 min", when: "Sunday",    urgent: false, done: true  },
];
const recommendations = [
  { id: "bergamot",  name: "Wild bergamot",   type: "Native perennial", value: "Supports 7 pollinator species",     care: "Full sun · Low care",       sun: true,  tag: "Native · Bees",         match: 98 },
  { id: "columbine", name: "Red columbine",   type: "Native perennial", value: "Early food for hummingbirds",       care: "Part shade · Low care",     sun: false, tag: "Native · Hummingbirds", match: 95 },
  { id: "goldenrod", name: "Showy goldenrod", short: "Goldenrod", type: "Native perennial", value: "Late-season bee habitat", care: "Full sun · Very low care", sun: true, tag: "Native · Butterflies", match: 92 },
  { id: "bluestem",  name: "Little bluestem", type: "Native grass",     value: "Shelter for overwintering insects", care: "Full sun · Very low care",  sun: true,  tag: "Native · Insects",      match: 89 },
];
const overviewPicks = ["bergamot", "goldenrod", "columbine"];

/* Neighborhood. Map positions are [left %, top %]. */
const community = {
  stats: [
    { value: "38",  label: "Participating gardens", note: "↑ 6 this season" },
    { value: "112", label: "Plant species logged",  note: "68 are native" },
    { value: "27",  label: "Pollinator species",    note: "Seen nearby" },
    { value: "4.2", unit: "ac", label: "Connected habitat", note: "Across 3 blocks" },
  ],
  you: [51, 48],
  gardens: [[14, 16, false], [42, 13, true], [87, 19, false], [9, 50, false], [69, 28, true], [19, 74, false], [83, 82, true], [60, 86, false]],
  pollinators: [[30, 36], [61, 62], [77, 45], [23, 59], [47, 24]],
  projects: [[62, 80], [27, 26], [80, 61]],
  activity: [
    ["SK", "Sam K.",   "Spotted a monarch butterfly", "2 streets away · 1h"],
    ["JR", "Jamie R.", "Shared native seedlings",     "0.4 mi · 3h"],
    ["ML", "Mina L.",  "Removed invasive ivy",        "1 street away · 1d"],
  ],
  challenge: { joined: false, neighbors: 23, goal: 36 },
};

/* Local places (sample listings). cats decides which filter tab shows each place. */
const places = [
  {
    name: "Sparrowhawk Native Plants", type: "Native plant nursery", cats: ["nursery"], miles: 1.2,
    detail: "Locally grown, pesticide-free native plants with seasonal pickup.",
    tags: ["Native plants", "Pollinator safe"], hours: "Open today · 10am–5pm",
    mark: "SP", tone: "green", badge: "green", pos: [21, 16],
  },
  {
    name: "Portland Nursery", type: "Garden center & advice", cats: ["nursery", "expert"], miles: 2.4,
    detail: "Broad plant selection with knowledgeable staff and a native plant section.",
    tags: ["Expert advice", "Supplies"], hours: "Open today · 9am–6pm",
    mark: "PN", tone: "blue", badge: "green", pos: [83, 27],
  },
  {
    name: "Colonel Summers Garden", type: "Community garden", cats: ["community"], miles: 0.8,
    detail: "Community plots, seasonal workshops, seed swaps, and volunteer days.",
    tags: ["Workshops", "Seed library"], hours: "Next event · Saturday 10am",
    mark: "CS", tone: "amber", badge: "blue", pos: [20, 82],
  },
  {
    name: "East Multnomah Soil & Water", type: "Local conservation help", cats: ["expert"], miles: 3.1,
    detail: "Free local guidance for native planting, rain gardens, and invasive removal.",
    tags: ["Free advice", "Site visits"], hours: "Office hours · Mon–Fri",
    mark: "SW", tone: "green", badge: "green", pos: [76, 86],
  },
];

/* ================= ICONS & PLANT PICTURES ================= */

const svg = (inner) => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${inner}</svg>`;
const icons = {
  heart: svg('<path d="M12 19.5s-7-4.3-7-9.6A3.9 3.9 0 0 1 12 7.6a3.9 3.9 0 0 1 7 2.3c0 5.3-7 9.6-7 9.6z"/>'),
  flower: svg('<g fill="currentColor" stroke="none"><circle cx="12" cy="12" r="2"/><circle cx="12" cy="6.5" r="1.8"/><circle cx="12" cy="17.5" r="1.8"/><circle cx="6.5" cy="12" r="1.8"/><circle cx="17.5" cy="12" r="1.8"/></g>'),
  pollinator: svg('<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="4"/>'),
  alert: svg('<path d="M12 6.5v7M12 17.3v.01" stroke-width="2.4"/>'),
  arrowUp: svg('<path d="M12 19V5M6.5 10.5 12 5l5.5 5.5"/>'),
  arrowRight: svg('<path d="M5 12h14M13.5 6.5 19 12l-5.5 5.5"/>'),
  check: svg('<path d="M5 12.5 9.5 17 19 7"/>'),
  x: svg('<path d="M7 7l10 10M17 7 7 17"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  sun: svg('<circle cx="12" cy="12" r="3.5"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6 7 7M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/>'),
  shield: svg('<path d="M12 3.5 5.5 6v5.5c0 4 2.8 7.4 6.5 8.5 3.7-1.1 6.5-4.5 6.5-8.5V6z"/>'),
};

/* Colors for each plant picture: background, flower shape and two flower colors. */
const plantStyles = {
  default:   { bg: "#e6ebdf", head: "bloom",   dark: "#9e7895", light: "#af87a5" },
  knotweed:  { bg: "#e8e2d6", head: "capsule", dark: "#b5a685" },
  tomato:    { bg: "#dfe8da", head: "bloom",   dark: "#c46f1c", light: "#e0b15e" },
  ragweed:   { bg: "#ebe4d8", head: "cluster", dark: "#a6a06f", light: "#bbb581" },
  bergamot:  { bg: "#e5e5ed", head: "bloom",   dark: "#82628a", light: "#9d78a7" },
  goldenrod: { bg: "#f0ead3", head: "bloom",   dark: "#c79425", light: "#d3aa42" },
  columbine: { bg: "#e8e1df", head: "bloom",   dark: "#af5353", light: "#c66a6a" },
  bluestem:  { bg: "#e2e5d4", head: "grass",   dark: "#8f794f", light: "#a7854f" },
};
const plantHeads = {
  bloom: (s) => `<g fill="${s.light}"><circle cx="24" cy="10.5" r="4.6"/><circle cx="29" cy="14.5" r="4.6"/><circle cx="27" cy="20.5" r="4.6"/><circle cx="21" cy="20.5" r="4.6"/><circle cx="19" cy="14.5" r="4.6"/></g><circle cx="24" cy="16" r="3" fill="${s.dark}"/>`,
  capsule: (s) => `<rect x="20" y="7" width="8" height="17" rx="4" fill="${s.dark}"/>`,
  cluster: (s) => `<g fill="${s.dark}"><circle cx="20.5" cy="14" r="5"/><circle cx="27.5" cy="13" r="5"/></g><circle cx="24" cy="19.5" r="5" fill="${s.light}"/>`,
  grass: (s) => `<g fill="none" stroke-width="2.4" stroke-linecap="round"><path d="M24 30V6" stroke="${s.light}"/><path d="M22 31 16 9" stroke="${s.dark}"/><path d="M26 31 32 10" stroke="${s.light}"/></g>`,
};
function plantArt(kind) {
  const s = plantStyles[kind] || plantStyles.default;
  return `<svg viewBox="0 0 48 48" aria-hidden="true">
    <path d="M24 44V22" stroke="#2f6f46" stroke-width="2" stroke-linecap="round"/>
    <path d="M24 39c0-6 4-9.5 9.5-9.5 0 6-4 9.5-9.5 9.5z" fill="#5c9e6c"/>
    <path d="M24 35c0-5-3.5-7.5-8-7.5 0 5 3.5 7.5 8 7.5z" fill="#3f8a57"/>
    ${plantHeads[s.head](s)}
  </svg>`;
}
const plantBg = (kind) => (plantStyles[kind] || plantStyles.default).bg;
const thumb = (kind, extraClass = "") =>
  `<span class="thumb ${extraClass}" style="--thumb-bg:${plantBg(kind)}">${plantArt(kind)}</span>`;
// Scan results show the visitor's own photo; sample data shows an illustration.
const plantThumb = (p, extraClass = "") =>
  p.photoUrl ? `<span class="thumb ${extraClass}"><img src="${p.photoUrl}" alt="" /></span>` : thumb(p.id, extraClass);

/* ================= HELPERS ================= */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// Escape text before putting it into HTML (important once data comes from users or an API).
const esc = (value) =>
  String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// Small wrapper around localStorage that never throws (private browsing, storage off, etc.).
const store = {
  get(key, fallback) {
    try { const value = JSON.parse(localStorage.getItem(key)); return value ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable: ignore */ }
  },
};

let toastTimer;
function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("is-visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 3800);
}

function countUp(el, target, duration = 1100) {
  if (reduceMotion) { el.textContent = target; return; }
  const start = performance.now();
  const tick = (now) => {
    const t = Math.min(Math.max((now - start) / duration, 0), 1);
    el.textContent = Math.round(target * (1 - Math.pow(1 - t, 3)));
    if (t < 1) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/* ================= SAVED STATE ================= */

let userAllergies = store.get("biobloom.allergyProfile", ["Pollen"]).filter((a) => allergyOptions.includes(a));
const savedPlants = new Set(store.get("biobloom.savedPlants", ["bergamot"]));
let tasks = store.get("biobloom.tasks", defaultTasks);
let selectedPlant = scanResult.plants[0].id;
const feedback = {};

const saveTasks = () => store.set("biobloom.tasks", tasks);
const plantById = (id) => scanResult.plants.find((p) => p.id === id);
const recById = (id) => recommendations.find((r) => r.id === id);

/* ================= OVERVIEW ================= */

function renderOverview() {
  const hour = new Date().getHours();
  const part = hour < 12 ? "morning" : hour < 18 ? "afternoon" : "evening";
  $("#greeting").textContent = `Good ${part}, ${garden.owner}`;
  $("#lastScanned").textContent = garden.lastScanned;

  const tip = seasonalTips.find((t) => t.months.includes(new Date().getMonth()));
  $("#tipTitle").textContent = tip.title;
  $("#tipText").textContent = tip.text;

  $("#stats").innerHTML = garden.stats
    .map((s) => `
      <li class="stat">
        <span class="stat-icon tone-${s.tone}">${icons[s.icon]}</span>
        <div>
          <p class="stat-label">${esc(s.label)}</p>
          <p class="stat-value">${esc(s.value)}</p>
          <p class="stat-note">${s.trend === "up" ? icons.arrowUp : ""}${esc(s.note)}</p>
        </div>
      </li>`)
    .join("");

  $("#attentionCount").textContent = garden.attention.length;
  $("#attentionList").innerHTML = garden.attention
    .map((item) => `
      <li>
        <a class="attention-row" href="#insights/${item.plant}">
          ${thumb(item.plant)}
          <span class="attention-main">
            <span class="attention-title">
              <span class="attention-name">${esc(item.name)}</span>
              <span class="pill pill-${item.tone}">${esc(item.tag)}</span>
            </span>
            <span class="attention-detail">${esc(item.detail)}</span>
          </span>
          <span class="chev">${icons.arrowRight}</span>
        </a>
      </li>`)
    .join("");

  renderScore();
  renderPlantPicks();
}

function renderScore() {
  const { score } = garden;
  const ring = $("#ringFill");
  const circumference = 2 * Math.PI * ring.r.baseVal.value;
  ring.style.strokeDasharray = circumference;
  ring.style.strokeDashoffset = circumference;
  $(".ring").setAttribute("aria-label", `Garden score ${score} out of 100`);
  $("#scoreRating").textContent = score >= 90 ? "Excellent" : score >= 75 ? "Very good" : score >= 55 ? "Fair" : "Needs work";
  $("#scoreHeadline").textContent = garden.scoreHeadline;

  $("#scoreBars").innerHTML = garden.breakdown
    .map((b) => `
      <li>
        <div class="bar-top"><span>${esc(b.label)}</span><strong>${esc(b.value)}%</strong></div>
        <div class="bar-track" role="progressbar" aria-label="${esc(b.label)}"
             aria-valuemin="0" aria-valuemax="100" aria-valuenow="${esc(b.value)}">
          <div class="bar-fill" data-value="${esc(b.value)}"></div>
        </div>
      </li>`)
    .join("");

  // Wait two frames so the browser paints the empty state, then animate to the real values.
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      ring.style.strokeDashoffset = circumference * (1 - score / 100);
      $$(".bar-fill").forEach((bar) => (bar.style.width = `${bar.dataset.value}%`));
      countUp($("#scoreValue"), score);
    })
  );
}

function renderPlantPicks() {
  $("#plantRecs").innerHTML = overviewPicks
    .map((id) => {
      const r = recById(id);
      const saved = savedPlants.has(id);
      return `
        <li class="plant-rec">
          ${thumb(id)}
          <span class="plant-rec-text">
            <strong>${esc(r.short || r.name)}</strong>
            <small>${esc(r.tag)}</small>
          </span>
          <button type="button" class="add-circle" data-save="${id}" aria-pressed="${saved}"
                  aria-label="${saved ? "Remove" : "Save"} ${esc(r.name)}">${saved ? icons.check : icons.plus}</button>
        </li>`;
    })
    .join("");
}

/* ================= GARDEN SCAN ================= */

const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
let scanPhotos = [];

function renderScanPage() {
  $("#allergyChips").innerHTML = allergyOptions
    .map((a) => `
      <label class="choice-chip">
        <input type="checkbox" name="allergy" value="${esc(a)}" class="sr-only" ${userAllergies.includes(a) ? "checked" : ""} />
        <span>${esc(a)}</span>
      </label>`)
    .join("");

  $("#checkList").innerHTML = scanChecks
    .map(([title, detail], i) => `
      <li>
        <span class="check-num">${String(i + 1).padStart(2, "0")}</span>
        <span><strong>${esc(title)}</strong><small>${esc(detail)}</small></span>
      </li>`)
    .join("");
}

function setScanStep(step) {
  $$("#scanSteps li").forEach((li, i) => {
    li.classList.toggle("is-done", i + 1 < step);
    li.classList.toggle("is-active", i + 1 === step);
    if (i + 1 === step) li.setAttribute("aria-current", "step");
    else li.removeAttribute("aria-current");
  });
}

function acceptPhotos(fileList) {
  const images = [...fileList].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
  const tooBig = images.filter((f) => f.size > MAX_PHOTO_BYTES);
  const ok = images.filter((f) => f.size <= MAX_PHOTO_BYTES);
  if (tooBig.length) showToast(`${plural(tooBig.length, "photo")} skipped: over 15 MB.`);
  if (!ok.length) return;
  scanPhotos = ok;
  renderPhotos();
}

function renderPhotos() {
  const hasPhotos = scanPhotos.length > 0;
  $("#dropzone").classList.toggle("has-photo", hasPhotos);
  $("#uploadEmpty").hidden = hasPhotos;
  $("#uploadFilled").hidden = !hasPhotos;

  const box = $("#previews");
  box.innerHTML = "";
  scanPhotos.slice(0, 3).forEach((file) => {
    const img = document.createElement("img");
    img.alt = "";
    img.src = URL.createObjectURL(file);
    img.onload = () => URL.revokeObjectURL(img.src);
    img.onerror = () => {
      // Some formats (HEIC on most desktop browsers) can't be previewed: show a plant picture instead.
      URL.revokeObjectURL(img.src);
      const fallback = document.createElement("template");
      fallback.innerHTML = thumb("default");
      img.replaceWith(fallback.content.firstElementChild);
    };
    box.append(img);
  });

  $("#photoName").textContent = scanPhotos.length === 1 ? scanPhotos[0].name : plural(scanPhotos.length, "photo");
  setScanStep(hasPhotos ? 2 : 1);
}

/* ================= PLANT INSIGHTS ================= */

function renderInsights() {
  $("#scanDate").textContent = `Scan complete · ${scanResult.date}`;
  $("#insightsTitle").textContent = scanResult.title;
  $("#insightsLead").textContent = scanResult.lead;
  $("#plantTotal").textContent = `${scanResult.plants.length + (scanResult.more || 0)} total`;
  $("#morePlants").hidden = !scanResult.more;
  $("#modelNote").hidden = !scanResult.real;
  $("#summaryStrip").innerHTML = scanResult.summary
    .map((s) => `
      <li>
        <span class="summary-icon tone-${s.tone}">${icons[s.icon]}</span>
        <strong>${esc(s.title)}</strong>
        <small>${esc(s.note)}</small>
      </li>`)
    .join("");
  renderPlantList();
  renderPlantDetail();
}

function renderPlantList() {
  $("#plantList").innerHTML = scanResult.plants
    .map((p) => `
      <li>
        <button type="button" class="plant-row" data-plant="${p.id}" aria-current="${p.id === selectedPlant}">
          ${plantThumb(p)}
          <span class="plant-row-text">
            <strong>${esc(p.name)}</strong>
            <small>${esc(p.latin)}</small>
          </span>
          <span class="pill pill-${p.tone}">${esc(p.status)}</span>
        </button>
      </li>`)
    .join("");
}

// Compares what a plant can trigger with the allergies the user picked on the scan page.
function allergyRisk(plant) {
  const matches = plant.triggers.filter((t) => userAllergies.includes(t));
  return matches.length
    ? [matches.map((m) => allergyWarnings[m]).join(" · "), "Caution", "amber"]
    : ["No known match", "Clear", "green"];
}

function renderPlantDetail() {
  const p = plantById(selectedPlant);
  const card = (icon, label, [value, pill, tone]) => `
    <div class="detail-card">
      <span class="detail-icon">${icons[icon]}</span>
      <div><small>${label}</small><strong>${esc(value)}</strong></div>
      <span class="pill pill-${tone}">${esc(pill)}</span>
    </div>`;

  const cards = p.cards || [["heart", "Plant health", p.health], ["pollinator", "Pollinator value", p.pollinators]];

  $("#plantDetail").innerHTML = `
    <div class="plant-hero">
      ${plantThumb(p, "thumb-lg")}
      <div>
        <div class="detail-pills">
          <span class="pill pill-${p.tone}">${esc(p.status)}</span>
          <span class="pill">${p.match}% match</span>
        </div>
        <h2>${esc(p.name)}</h2>
        <p class="latin">${esc(p.latin)}</p>
        <p class="location-line">${esc(p.where)}</p>
      </div>
    </div>

    <div class="detail-grid">
      ${cards.map(([icon, label, value]) => card(icon, label, value)).join("")}
      ${card("shield", "Your allergy risk", allergyRisk(p))}
    </div>

    <section class="care">
      <div class="care-head">
        <h3>Recommended next steps</h3>
        <span>Personalized for this plant</span>
      </div>
      <ol class="care-steps">${p.steps.map((step) => `<li>${esc(step)}</li>`).join("")}</ol>
    </section>

    <div class="detail-foot">
      <span>Was this identification helpful?</span>
      <div class="feedback" role="group" aria-label="Identification feedback">
        <button type="button" data-feedback="yes" aria-pressed="${feedback[p.id] === "yes"}">Yes</button>
        <button type="button" data-feedback="unsure" aria-pressed="${feedback[p.id] === "unsure"}">Not sure</button>
      </div>
      <button type="button" class="btn btn-primary" data-add-plan="${p.id}">Add to action plan →</button>
    </div>`;
}

function selectPlant(id, { scroll = false } = {}) {
  if (!plantById(id)) return;
  selectedPlant = id;
  renderPlantList();
  renderPlantDetail();
  if (scroll && window.matchMedia("(max-width: 1000px)").matches) {
    $("#plantDetail").scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
  }
}

// Turn the model's answers for each photo into the Plant insights page.
function buildScanResult(results) {
  const plants = [];
  const bySlug = new Map();
  let unreadable = 0;

  results.forEach((r, i) => {
    if (r.error) { unreadable++; return; }
    const best = r.top[0];
    const pct = Math.round(best.prob * 100);
    const photoUrl = URL.createObjectURL(r.file);

    if (!r.sure) {
      plants.push({
        id: `photo${i}-unsure`, group: "unsure", name: "Not sure yet",
        latin: `Best guess: ${best.common} (${pct}%)`, status: "Unsure", tone: "amber", match: pct,
        where: `From photo ${i + 1}`, photoUrl, triggers: [],
        cards: [
          ["flower", "Best guess", [best.common, `${pct}%`, "amber"]],
          ["pollinator", "Other possibilities", [r.top.slice(1).map((t) => `${t.common} (${Math.round(t.prob * 100)}%)`).join(" · "), "Check", "neutral"]],
        ],
        steps: [
          "Take a closer, well-lit photo of the leaves or flowers",
          "Try a photo with just this one plant in it",
          "It may be a plant BioBloom doesn’t know yet",
        ],
      });
      return;
    }

    const seen = bySlug.get(best.slug);
    if (seen) {  // same plant in several photos: keep one entry, with the clearest photo
      seen.photos++;
      seen.where = `Seen in ${seen.photos} of your photos`;
      if (pct > seen.match) Object.assign(seen, { match: pct, photoUrl });
      return;
    }
    const { info, pollinators, triggers, steps, family } = plantInfo(best);
    const group = best.group === "unknown" ? "nonnative" : best.group;  // grouped with non-natives in the summary
    const plant = {
      id: `photo${i}-${best.slug}`, slug: best.slug, group,
      name: best.common, latin: family ? `${best.sci} · ${family}` : best.sci,
      status: info.status, tone: info.tone, match: pct, photos: 1,
      where: `From photo ${i + 1}`, photoUrl, triggers, steps,
      cards: [["flower", "Massachusetts status", info.statusCard], ["pollinator", "Pollinator value", pollinators]],
    };
    bySlug.set(best.slug, plant);
    plants.push(plant);
  });

  const order = { invasive: 0, unsure: 1, native: 2, nonnative: 3 };
  plants.sort((a, b) => order[a.group] - order[b.group] || b.match - a.match);
  const count = (g) => plants.filter((p) => p.group === g).length;
  const species = plants.length - count("unsure");
  const invasive = count("invasive");

  scanResult = {
    real: true,
    date: new Date().toLocaleDateString("en-US", { month: "long", day: "numeric" }),
    title: species ? `We found ${species} plant species` : "We couldn’t identify these plants",
    lead: invasive
      ? `${plural(invasive, "invasive plant")} ${invasive === 1 ? "needs" : "need"} your attention.`
      : species ? "No invasive plants turned up in these photos." : "Try closer, well-lit photos of single plants.",
    summary: [
      { tone: "red",   icon: "x",          title: `${invasive} invasive`,              note: invasive ? "Removal advised" : "None found" },
      { tone: "green", icon: "check",      title: `${count("native")} native`,          note: "Keep and add more" },
      { tone: "blue",  icon: "pollinator", title: `${count("nonnative")} non-native`, note: "Not invasive" },
      { tone: "amber", icon: "alert",      title: `${count("unsure")} unsure`,
        note: unreadable ? `${plural(unreadable, "photo")} couldn’t be read` : "Try a closer photo" },
    ],
    plants,
  };
  if (plants.length) selectedPlant = plants[0].id;
  return { species, unreadable };
}

/* ================= ACTION PLAN ================= */

let recFilter = "all";

function renderTasks() {
  $("#taskCount").textContent = plural(tasks.length, "task");
  $("#taskList").innerHTML = tasks
    .map((t, i) => `
      <li class="task-row${t.done ? " is-done" : ""}">
        <input type="checkbox" class="checkbox" id="task-${i}" data-task="${i}" ${t.done ? "checked" : ""} />
        <label class="task-text" for="task-${i}">
          <strong>${esc(t.title)}</strong>
          <small>${esc(t.detail)}</small>
        </label>
        <span class="pill${t.urgent && !t.done ? " pill-amber" : ""}">${esc(t.when)}</span>
      </li>`)
    .join("");
}

function renderRecommendations() {
  const list = recommendations.filter((r) =>
    recFilter === "sun" ? r.sun : recFilter === "care" ? /low care/i.test(r.care) : true
  );
  $("#recommendGrid").innerHTML = list
    .map((r) => {
      const saved = savedPlants.has(r.id);
      return `
        <li class="card recommend-card">
          <div class="recommend-image">
            ${plantArt(r.id)}
            <span class="pill pill-green">${r.match}% match</span>
          </div>
          <div class="recommend-body">
            <span class="recommend-type">${esc(r.type)}</span>
            <h3>${esc(r.name)}</h3>
            <p>${esc(r.value)}</p>
            <p class="care-meta">${icons.sun}${esc(r.care)}</p>
            <button type="button" class="btn ${saved ? "btn-primary" : "btn-outline"} btn-block" data-save="${r.id}" aria-pressed="${saved}">
              ${saved ? "✓ Saved to garden" : "+ Save plant"}
            </button>
          </div>
        </li>`;
    })
    .join("");
}

function toggleSaved(id) {
  const r = recById(id);
  if (savedPlants.has(id)) {
    savedPlants.delete(id);
    showToast(`Removed ${r.name} from your saved plants.`);
  } else {
    savedPlants.add(id);
    showToast(`Saved ${r.name} to your garden plan.`);
  }
  store.set("biobloom.savedPlants", [...savedPlants]);
  renderPlantPicks();
  renderRecommendations();
}

function addPlantToPlan(id) {
  const p = plantById(id);
  const title = p.steps[0];
  if (tasks.some((t) => t.title === title)) {
    showToast("That step is already in your action plan.");
  } else {
    tasks.unshift({ title, detail: `${p.name} · ${p.where.split(" · ").pop()}`, when: "This week", urgent: p.tone !== "green", done: false });
    saveTasks();
    renderTasks();
    showToast(`Added “${title}” to your action plan.`);
  }
  location.hash = "#plan";
}

function exportPlan() {
  const lines = [
    "BioBloom action plan: Meadow Lane garden",
    "",
    "PRIORITY",
    "- Safely remove Japanese knotweed (45–60 min, northeast border, best this week)",
    "",
    "THIS WEEK",
    ...tasks.map((t) => `[${t.done ? "x" : " "}] ${t.title}: ${t.detail} (${t.when})`),
    "",
    "PLANTS TO ADD",
    ...(savedPlants.size
      ? recommendations.filter((r) => savedPlants.has(r.id)).map((r) => `- ${r.name}: ${r.value} (${r.care})`)
      : ["- None saved yet"]),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const link = Object.assign(document.createElement("a"), {
    href: URL.createObjectURL(blob),
    download: "biobloom-action-plan.txt",
  });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  showToast("Your action plan was downloaded.");
}

/* ================= NEIGHBORHOOD ================= */

function renderCommunity() {
  $("#communityStats").innerHTML = community.stats
    .map((s) => `
      <li>
        <strong>${esc(s.value)}${s.unit ? `<small>${esc(s.unit)}</small>` : ""}</strong>
        <span>${esc(s.label)}</span>
        <em>${esc(s.note)}</em>
      </li>`)
    .join("");

  const at = ([x, y]) => `left:${x}%;top:${y}%`;
  $("#communityPins").innerHTML = [
    ...community.gardens.map((g) => `<span class="pin-garden${g[2] ? " is-native" : ""}" style="${at(g)}"></span>`),
    ...community.pollinators.map((p) => `<span class="pin-pollinator" style="${at(p)}"></span>`),
    ...community.projects.map((p) => `<span class="pin-project" style="${at(p)}"></span>`),
    `<span class="pin-you" style="${at(community.you)}">You</span>`,
  ].join("");

  $("#activityList").innerHTML = community.activity
    .map(([initials, name, update, meta]) => `
      <li class="activity-row">
        <span class="avatar" aria-hidden="true">${esc(initials)}</span>
        <div>
          <strong>${esc(name)}</strong>
          <p>${esc(update)}</p>
          <small>${esc(meta)}</small>
        </div>
      </li>`)
    .join("");

  renderChallenge();
}

function renderChallenge() {
  const c = community.challenge;
  const count = c.neighbors + (c.joined ? 1 : 0);
  const pct = Math.round((count / c.goal) * 100);
  $("#challengeCount").textContent = `${count} neighbors joined`;
  $("#challengePct").textContent = `${pct}%`;
  $("#challengeBar").style.width = `${pct}%`;
  $("#challengeProgress").setAttribute("aria-valuenow", pct);
  const btn = $("#joinChallenge");
  btn.textContent = c.joined ? "✓ You’re in" : "Join the challenge";
  btn.classList.toggle("btn-primary", !c.joined);
  btn.classList.toggle("btn-outline", c.joined);
  btn.setAttribute("aria-pressed", c.joined);
}

/* ================= LOCAL PLACES ================= */

let placeCategory = "all";
let placeRadius = 5;
let selectedPlace = 0;
let mapZoom = 1;

const mapsUrl = (p) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.name}, Portland, OR`)}`;

function visiblePlaces() {
  return places
    .map((p, index) => ({ ...p, index }))
    .filter((p) => (placeCategory === "all" || p.cats.includes(placeCategory)) && p.miles <= placeRadius);
}

function renderPlaces() {
  const visible = visiblePlaces();
  if (visible.length && !visible.some((p) => p.index === selectedPlace)) selectedPlace = visible[0].index;

  $("#placesCount").textContent = plural(visible.length, "trusted place");
  $("#placeList").innerHTML = visible.length
    ? visible
        .map((p) => `
          <li class="card place-card${p.index === selectedPlace ? " is-selected" : ""}">
            <span class="place-mark tone-${p.tone}" aria-hidden="true">${esc(p.mark)}</span>
            <div class="place-copy">
              <div class="place-title-row">
                <div>
                  <span class="place-type">${esc(p.type)}</span>
                  <h3>${esc(p.name)}</h3>
                </div>
                <span class="pill pill-${p.badge}">${icons.check}Verified</span>
              </div>
              <p>${esc(p.detail)}</p>
              <ul class="place-tags">${p.tags.map((t) => `<li class="pill">${esc(t)}</li>`).join("")}</ul>
              <div class="place-meta">
                <strong>${esc(p.hours)}</strong>
                <span>${p.miles} mi away</span>
              </div>
            </div>
            <div class="place-actions">
              <button type="button" class="btn btn-outline btn-sm" data-select-place="${p.index}">Details</button>
              <a class="btn btn-primary btn-sm" href="${mapsUrl(p)}" target="_blank" rel="noopener">Directions ↗</a>
            </div>
          </li>`)
        .join("")
    : `<li class="empty-state">No places match. Try a wider distance or another category.</li>`;

  $("#placePins").innerHTML = places
    .map((p, i) => {
      const shown = visible.some((v) => v.index === i);
      return `<button type="button" class="place-pin" style="left:${p.pos[0]}%;top:${p.pos[1]}%"
                data-select-place="${i}" aria-pressed="${i === selectedPlace}" aria-label="${esc(p.name)}"${shown ? "" : " hidden"}>${i + 1}</button>`;
    })
    .join("");

  const sel = places[selectedPlace];
  $("#mapPreview").innerHTML = `
    <span class="place-mark tone-${sel.tone}" aria-hidden="true">${esc(sel.mark)}</span>
    <span>
      <strong>${esc(sel.name)}</strong>
      <small>${sel.miles} mi · ${esc(sel.type)}</small>
    </span>
    <a class="icon-btn ghost" href="${mapsUrl(sel)}" target="_blank" rel="noopener" aria-label="Directions to ${esc(sel.name)}">${icons.arrowRight}</a>`;
}

/* ================= SIGN IN ================= */

function renderLoginArt() {
  const bubble = (kind, size, left, top) =>
    `<span class="garden-bubble" style="--thumb-bg:${plantBg(kind)};width:${size}px;height:${size}px;left:${left}px;top:${top}px">${plantArt(kind)}</span>`;
  $("#loginGarden").innerHTML = `
    <span class="orbit orbit-one"></span>
    <span class="orbit orbit-two"></span>
    ${bubble("bergamot", 88, 118, 68)}
    ${bubble("goldenrod", 50, 15, 86)}
    ${bubble("columbine", 50, 245, 22)}
    ${bubble("bluestem", 50, 254, 143)}
    ${bubble("tomato", 50, 78, 8)}`;
}

function finishSignIn() {
  // Preview only: nothing is checked or sent anywhere. Clear the password field right away.
  $("#loginPassword").value = "";
  location.hash = "#overview";
  showToast(`Welcome back, ${garden.owner}! (Preview: sign-in isn’t connected yet.)`);
}

/* ================= ROUTER ================= */

const pageTitles = {
  overview: "Overview",
  scan: "Garden scan",
  insights: "Plant insights",
  plan: "Action plan",
  neighborhood: "Neighborhood",
  places: "Local places",
  login: "Sign in",
};
let firstRoute = true;

function route() {
  const [name, param] = decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("/");
  const page = pageTitles[name] ? name : "overview";

  $$("[data-page]").forEach((el) => (el.hidden = el.dataset.page !== page));
  $("#app").hidden = page === "login";
  $$("[data-nav]").forEach((link) => {
    const active = link.dataset.nav === page;
    link.classList.toggle("is-active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
  document.title = page === "overview" ? "BioBloom · Grow a living garden" : `${pageTitles[page]} · BioBloom`;
  if (page === "insights" && param) selectPlant(param);
  setLocationMenu(false);

  // After the first load, jump to the top and move keyboard focus to the new page's heading.
  if (!firstRoute) {
    window.scrollTo(0, 0);
    const heading = $(`[data-page="${page}"] h1`);
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  firstRoute = false;
}

/* ================= EVENTS ================= */

// One click listener for buttons that appear on several pages.
document.addEventListener("click", (e) => {
  const soon = e.target.closest("[data-soon]");
  if (soon) {
    e.preventDefault();
    showToast(`${soon.dataset.soon} is coming soon.`);
    return;
  }
  const save = e.target.closest("[data-save]");
  if (save) return toggleSaved(save.dataset.save);

  const placeBtn = e.target.closest("[data-select-place]");
  if (placeBtn) {
    selectedPlace = Number(placeBtn.dataset.selectPlace);
    renderPlaces();
    return;
  }
  if (!e.target.closest(".location")) setLocationMenu(false);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") setLocationMenu(false);
});

// Location menu
const locationBtn = $("#locationBtn");
const locationMenu = $("#locationMenu");
function setLocationMenu(open) {
  locationMenu.hidden = !open;
  locationBtn.setAttribute("aria-expanded", open);
}
locationBtn.addEventListener("click", () => setLocationMenu(locationMenu.hidden));
locationMenu.addEventListener("click", (e) => {
  const option = e.target.closest("[data-location]");
  if (!option) return;
  $$("[data-location]", locationMenu).forEach((b) => b.setAttribute("aria-pressed", b === option));
  $("#locationLabel").textContent = option.dataset.location;
  setLocationMenu(false);
  showToast(`Your area is now ${option.dataset.location}.`);
});

// Notifications
$("#notifBtn").addEventListener("click", (e) => {
  const btn = e.currentTarget;
  btn.querySelector(".badge-dot")?.remove();
  btn.setAttribute("aria-label", "Notifications");
  const n = garden.attention.length;
  showToast(`${plural(n, "item")} need${n === 1 ? "s" : ""} your attention this week.`);
});

// Garden scan: photos
const photoInput = $("#photoInput");
const dropzone = $("#dropzone");
photoInput.addEventListener("change", () => acceptPhotos(photoInput.files));
["dragenter", "dragover"].forEach((type) =>
  dropzone.addEventListener(type, (e) => { e.preventDefault(); dropzone.classList.add("is-drag"); })
);
["dragleave", "drop"].forEach((type) =>
  dropzone.addEventListener(type, (e) => { e.preventDefault(); dropzone.classList.remove("is-drag"); })
);
dropzone.addEventListener("drop", (e) => acceptPhotos(e.dataTransfer.files));

// Garden scan: allergy profile (saved in this browser only)
$("#allergyChips").addEventListener("change", () => {
  userAllergies = $$('input[name="allergy"]:checked').map((box) => box.value);
  store.set("biobloom.allergyProfile", userAllergies);
  renderPlantDetail();
});

// Garden scan: submit. The plant model runs in this browser (see plant-model.js).
const MAX_SCAN_PHOTOS = 20;
$("#scanForm").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!scanPhotos.length) {
    showToast("Add at least one garden photo to start a scan.");
    photoInput.focus();
    return;
  }
  const photos = scanPhotos.slice(0, MAX_SCAN_PHOTOS);
  const skipped = scanPhotos.length > MAX_SCAN_PHOTOS ? ` Only the first ${MAX_SCAN_PHOTOS} photos were checked.` : "";
  const button = $("#analyzeBtn");
  const status = $("#scanStatus");
  button.disabled = true;
  status.hidden = false;
  setScanStep(3);
  try {
    const results = await BioBloomModel.identify(photos, ({ stage, index, total }) => {
      status.textContent =
        stage === "loading" ? "Loading BioBloom’s plant model…" :
        stage === "identifying" ? `Identifying photo ${index + 1} of ${total}…` : "";
    });
    const { species, unreadable } = buildScanResult(results);
    const { labels } = await BioBloomModel.load();  // already loaded: just reads the plant count
    $("#modelCount").textContent = labels.length.toLocaleString("en-US");
    garden.lastScanned = new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" });
    $("#lastScanned").textContent = garden.lastScanned;
    renderInsights();
    scanPhotos = [];
    photoInput.value = "";
    renderPhotos();
    location.hash = scanResult.plants.length ? `#insights/${selectedPlant}` : "#insights";
    showToast(`Identified ${plural(species, "plant")}${unreadable ? `; ${plural(unreadable, "photo")} couldn’t be read` : ""}.${skipped}`);
  } catch (err) {
    console.error(err);
    showToast("Couldn’t load the plant model. Check your connection and try again.");
    setScanStep(2);
  } finally {
    button.disabled = false;
    status.hidden = true;
  }
});

// Plant insights
$("#plantList").addEventListener("click", (e) => {
  const row = e.target.closest("[data-plant]");
  if (!row) return;
  history.replaceState(null, "", `#insights/${row.dataset.plant}`);
  selectPlant(row.dataset.plant, { scroll: true });
});
$("#plantDetail").addEventListener("click", (e) => {
  const fb = e.target.closest("[data-feedback]");
  if (fb) {
    feedback[selectedPlant] = fb.dataset.feedback;
    renderPlantDetail();
    showToast("Thanks! Your feedback helps improve plant identification.");
    return;
  }
  const add = e.target.closest("[data-add-plan]");
  if (add) addPlantToPlan(add.dataset.addPlan);
});

// Action plan: tasks
$("#taskList").addEventListener("change", (e) => {
  const box = e.target.closest("[data-task]");
  if (!box) return;
  tasks[Number(box.dataset.task)].done = box.checked;
  saveTasks();
  renderTasks();
});
const addTaskForm = $("#addTaskForm");
const addTaskBtn = $("#addTaskBtn");
function showAddTask(open) {
  addTaskForm.hidden = !open;
  addTaskBtn.hidden = open;
  if (open) $("#newTask").focus();
  else addTaskForm.reset();
}
addTaskBtn.addEventListener("click", () => showAddTask(true));
$("#cancelTask").addEventListener("click", () => showAddTask(false));
addTaskForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const title = $("#newTask").value.trim();
  if (!title) return;
  tasks.push({ title, detail: "Added by you", when: "This week", urgent: false, done: false });
  saveTasks();
  renderTasks();
  showAddTask(false);
  showToast("Task added.");
});
$("#exportPlan").addEventListener("click", exportPlan);
$("#recFilters").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-filter]");
  if (!chip) return;
  recFilter = chip.dataset.filter;
  $$("[data-filter]").forEach((b) => b.setAttribute("aria-pressed", b === chip));
  renderRecommendations();
});

// Neighborhood
$("#mapFilters").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-layer]");
  if (!chip) return;
  const on = chip.getAttribute("aria-pressed") !== "true";
  chip.setAttribute("aria-pressed", on);
  $("#communityMap").classList.toggle(`show-${chip.dataset.layer}`, on);
});
$("#joinChallenge").addEventListener("click", () => {
  community.challenge.joined = !community.challenge.joined;
  renderChallenge();
  showToast(community.challenge.joined ? "You joined the June challenge!" : "You left the June challenge.");
});

// Local places
$("#placeCategories").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-category]");
  if (!chip) return;
  placeCategory = chip.dataset.category;
  $$("[data-category]").forEach((b) => b.setAttribute("aria-pressed", b === chip));
  renderPlaces();
});
$("#placeRadius").addEventListener("change", (e) => {
  placeRadius = Number(e.target.value);
  renderPlaces();
});
$("#searchPlaces").addEventListener("click", () => {
  renderPlaces();
  showToast(`Showing ${plural(visiblePlaces().length, "place")} within ${plural(placeRadius, "mile")} of Meadow Lane.`);
});
$$("[data-zoom]").forEach((btn) =>
  btn.addEventListener("click", () => {
    mapZoom = Math.min(2, Math.max(1, mapZoom + (btn.dataset.zoom === "in" ? 0.25 : -0.25)));
    $("#placesMapLayer").style.transform = `scale(${mapZoom})`;
  })
);

// Sign in
$("#loginForm").addEventListener("submit", (e) => { e.preventDefault(); finishSignIn(); });
$("#googleLogin").addEventListener("click", finishSignIn);
$("#togglePassword").addEventListener("click", (e) => {
  const input = $("#loginPassword");
  const show = input.type === "password";
  input.type = show ? "text" : "password";
  e.currentTarget.setAttribute("aria-pressed", show);
  e.currentTarget.setAttribute("aria-label", show ? "Hide password" : "Show password");
});

/* ================= START ================= */

// Build the phone tab bar from the sidebar links so the two always match.
$("#mobileNav").innerHTML = $$(".sidebar .nav-link")
  .map((link) => `
    <a href="${link.getAttribute("href")}" data-nav="${link.dataset.nav}">
      ${link.querySelector("svg").outerHTML}
      <span>${esc(link.dataset.short)}</span>
    </a>`)
  .join("");

renderOverview();
renderScanPage();
renderInsights();
renderTasks();
renderRecommendations();
renderCommunity();
renderPlaces();
renderLoginArt();
window.addEventListener("hashchange", route);
route();
