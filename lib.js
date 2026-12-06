/* Rechenlogik: Mengen lesen, umrechnen, schön runden, Einkaufsliste bilden.
   Reine Funktionen, ohne Zugriff auf die Seite (damit sie sich einzeln testen lassen). */
(function (root) {
  "use strict";

  /* ---------- Zahlen lesen ---------- */

  const FRACTIONS = {
    "½": 0.5, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 0.25, "¾": 0.75,
    "⅕": 0.2, "⅖": 0.4, "⅗": 0.6, "⅘": 0.8, "⅙": 1 / 6, "⅚": 5 / 6,
    "⅛": 0.125, "⅜": 0.375, "⅝": 0.625, "⅞": 0.875
  };
  const FRAC_CHARS = Object.keys(FRACTIONS).join("");
  const RE_INT_FRAC = new RegExp("^(\\d+)\\s*([" + FRAC_CHARS + "])");
  const RE_FRAC = new RegExp("^([" + FRAC_CHARS + "])");
  const RE_MIXED = /^(\d+)\s+(\d+)\/(\d+)(?!\d)/;
  const RE_SLASH = /^(\d+)\/(\d+)(?!\d)/;
  const RE_DEC = /^(\d+(?:[.,]\d+)?)/;
  const RE_PREFIX = /^\s*(ca\.?|circa|etwa|ungefähr)\s+/i;
  const RE_RANGE = /^\s*[-–—]\s*/;

  function readNumber(s) {
    let m;
    if ((m = RE_INT_FRAC.exec(s))) return { value: Number(m[1]) + FRACTIONS[m[2]], len: m[0].length };
    if ((m = RE_FRAC.exec(s))) return { value: FRACTIONS[m[1]], len: m[0].length };
    if ((m = RE_MIXED.exec(s))) {
      const den = Number(m[3]);
      if (den === 0) return null;
      return { value: Number(m[1]) + Number(m[2]) / den, len: m[0].length };
    }
    if ((m = RE_SLASH.exec(s))) {
      const den = Number(m[2]);
      if (den === 0) return null;
      return { value: Number(m[1]) / den, len: m[0].length };
    }
    if ((m = RE_DEC.exec(s))) return { value: parseFloat(m[1].replace(",", ".")), len: m[0].length };
    return null;
  }

  /* ---------- Einheiten ---------- */

  // dim: "mass" (Basis g), "vol" (Basis ml), sonst eigene Gruppe pro Einheit; "pc" = Stück
  const UNIT_DEFS = [
    { canon: "kg", plural: "kg", names: ["kg"], dim: "mass", f: 1000 },
    { canon: "g", plural: "g", names: ["g"], dim: "mass", f: 1 },
    { canon: "ml", plural: "ml", names: ["ml"], dim: "vol", f: 1 },
    { canon: "cl", plural: "cl", names: ["cl"], dim: "vol", f: 10 },
    { canon: "dl", plural: "dl", names: ["dl"], dim: "vol", f: 100 },
    { canon: "l", plural: "l", names: ["l"], dim: "vol", f: 1000 },
    { canon: "EL", plural: "EL", names: ["EL", "Esslöffel"], dim: "el", f: 1 },
    { canon: "TL", plural: "TL", names: ["TL", "Teelöffel"], dim: "tl", f: 1 },
    { canon: "Msp", plural: "Msp", names: ["Msp", "Messerspitze", "Messerspitzen"], dim: "msp", f: 1 },
    { canon: "Prise", plural: "Prisen", names: ["Prise", "Prisen"], dim: "prise", f: 1 },
    { canon: "Bund", plural: "Bund", names: ["Bund", "Bündel"], dim: "bund", f: 1 },
    { canon: "Zehe", plural: "Zehen", names: ["Zehe", "Zehen"], dim: "zehe", f: 1 },
    { canon: "Dose", plural: "Dosen", names: ["Dose", "Dosen"], dim: "dose", f: 1 },
    { canon: "Päckli", plural: "Päckli", names: ["Päckli", "Päckchen", "Pack", "Packung", "Packungen", "Pkg"], dim: "paeckli", f: 1 },
    { canon: "Becher", plural: "Becher", names: ["Becher"], dim: "becher", f: 1 },
    { canon: "Scheibe", plural: "Scheiben", names: ["Scheibe", "Scheiben"], dim: "scheibe", f: 1 },
    { canon: "Stück", plural: "Stück", names: ["Stück", "Stk"], dim: "pc", f: 1 },
    { canon: "Handvoll", plural: "Handvoll", names: ["Handvoll"], dim: "handvoll", f: 1 },
    { canon: "Zweig", plural: "Zweige", names: ["Zweig", "Zweige"], dim: "zweig", f: 1 },
    { canon: "Stängel", plural: "Stängel", names: ["Stängel", "Stengel"], dim: "staengel", f: 1 },
    { canon: "Tasse", plural: "Tassen", names: ["Tasse", "Tassen"], dim: "tasse", f: 1 },
    { canon: "Glas", plural: "Gläser", names: ["Glas", "Gläser"], dim: "glas", f: 1 },
    { canon: "Stange", plural: "Stangen", names: ["Stange", "Stangen"], dim: "stange", f: 1 },
    { canon: "Kopf", plural: "Köpfe", names: ["Kopf", "Köpfe"], dim: "kopf", f: 1 },
    { canon: "Blatt", plural: "Blätter", names: ["Blatt", "Blätter"], dim: "blatt", f: 1 },
    { canon: "Würfel", plural: "Würfel", names: ["Würfel"], dim: "wuerfel", f: 1 }
  ];
  const UNIT_BY_NAME = new Map();
  const unitNames = [];
  for (const def of UNIT_DEFS) {
    for (const name of def.names) {
      UNIT_BY_NAME.set(name.toLowerCase(), def);
      unitNames.push(name);
    }
  }
  unitNames.sort((a, b) => b.length - a.length);
  const RE_UNIT = new RegExp("^(" + unitNames.join("|") + ")\\.?(?![A-Za-zÀ-ÿ])", "i");

  /* ---------- Zeile lesen ---------- */

  function parseLine(line) {
    const original = String(line == null ? "" : line);
    const s = original.trim();
    const out = { original, prefix: "", qty: null, qtyMax: null, unit: null, rest: s };
    const pm = RE_PREFIX.exec(s);
    const after = pm ? s.slice(pm[0].length) : s;
    const n = readNumber(after);
    if (!n || !(n.value > 0)) return out;
    let pos = n.len;
    let qtyMax = null;
    const rm = RE_RANGE.exec(after.slice(pos));
    if (rm) {
      const n2 = readNumber(after.slice(pos + rm[0].length));
      if (n2 && n2.value > n.value) {
        qtyMax = n2.value;
        pos += rm[0].length + n2.len;
      }
    }
    let rest = after.slice(pos).trim();
    let unit = null;
    const um = RE_UNIT.exec(rest);
    if (um) {
      unit = UNIT_BY_NAME.get(um[1].toLowerCase()) || null;
      rest = rest.slice(um[0].length).trim();
    }
    out.prefix = pm ? pm[0].trimStart() : "";
    out.qty = n.value;
    out.qtyMax = qtyMax;
    out.unit = unit;
    out.rest = rest;
    return out;
  }

  /* ---------- Schön runden und formatieren ---------- */

  function roundStep(v, step) {
    return Math.round(v / step) * step;
  }

  function fmtDec(v) {
    let t = (Math.round(v * 100) / 100).toFixed(2);
    t = t.replace(/0+$/, "").replace(/\.$/, "");
    return t.replace(".", ",");
  }

  const FRAC_GLYPH = { 0: "", 3: "¼", 4: "⅓", 6: "½", 8: "⅔", 9: "¾" };

  // Stückzahlen, Löffel, Prisen ...: ganze Zahlen, Halbe, Viertel, Drittel
  function formatCount(v) {
    if (!(v > 0)) return "0";
    if (v >= 10) return fmtDec(Math.round(v));
    let whole;
    let twelfths;
    if (v >= 4) {
      const r = Math.max(0.5, roundStep(v, 0.5));
      whole = Math.floor(r);
      twelfths = Math.round((r - whole) * 12);
    } else {
      const frac = v - Math.floor(v);
      if (Math.abs(frac - 1 / 3) < 0.04) { whole = Math.floor(v); twelfths = 4; }
      else if (Math.abs(frac - 2 / 3) < 0.04) { whole = Math.floor(v); twelfths = 8; }
      else {
        const r = Math.max(0.25, roundStep(v, 0.25));
        whole = Math.floor(r);
        twelfths = Math.round((r - whole) * 12);
      }
    }
    if (twelfths === 12) { whole += 1; twelfths = 0; }
    return (whole > 0 ? String(whole) : "") + (FRAC_GLYPH[twelfths] || "");
  }

  function roundMassG(g) {
    if (g < 10) return Math.max(0.5, roundStep(g, 0.5));
    if (g < 100) return Math.round(g);
    if (g < 1000) return Math.round(g / 5) * 5;
    return g;
  }
  function roundDl(dl) {
    return Math.max(0.25, roundStep(dl, dl < 5 ? 0.25 : 0.5));
  }
  function metricUnitFor(dim, base) {
    if (dim === "mass") return roundMassG(base) >= 1000 ? "kg" : "g";
    if (base < 100) return roundStep(base, 5) >= 100 ? "dl" : "ml";
    return roundDl(base / 100) >= 10 ? "l" : "dl";
  }
  function metricNumber(base, unit) {
    switch (unit) {
      case "g": return fmtDec(roundMassG(base));
      case "kg": return fmtDec(Math.max(0.05, roundStep(base / 1000, 0.05)));
      case "ml": return fmtDec(Math.max(5, roundStep(base, 5)));
      case "dl": return fmtDec(roundDl(base / 100));
      default: return fmtDec(Math.max(0.05, roundStep(base / 1000, 0.05))); // l
    }
  }
  // Menge in Basiseinheit (g oder ml) -> "1,5 kg", "2,5 dl" ...
  function formatMetric(dim, base) {
    const unit = metricUnitFor(dim, base);
    return metricNumber(base, unit) + " " + unit;
  }

  /* ---------- Mehrzahl bei Einheiten und Zutaten ---------- */

  const NOUN_PAIRS = [
    ["Ei", "Eier"], ["Zwiebel", "Zwiebeln"], ["Tomate", "Tomaten"], ["Kartoffel", "Kartoffeln"],
    ["Karotte", "Karotten"], ["Zitrone", "Zitronen"], ["Limette", "Limetten"], ["Gurke", "Gurken"],
    ["Banane", "Bananen"], ["Birne", "Birnen"], ["Orange", "Orangen"], ["Apfel", "Äpfel"],
    ["Knoblauchzehe", "Knoblauchzehen"], ["Schalotte", "Schalotten"], ["Aubergine", "Auberginen"],
    ["Avocado", "Avocados"], ["Champignon", "Champignons"], ["Peperoncino", "Peperoncini"],
    ["Pfirsich", "Pfirsiche"], ["Zucchetto", "Zucchetti"], ["Rüebli", "Rüebli"]
  ];
  const NOUN_LOOKUP = new Map();
  for (const [s, p] of NOUN_PAIRS) {
    NOUN_LOOKUP.set(s, { s, p });
    NOUN_LOOKUP.set(p, { s, p });
  }

  function adjustNoun(rest, value) {
    const m = /^([A-Za-zÄÖÜäöüß]+)([\s\S]*)$/.exec(rest);
    if (!m) return rest;
    const pair = NOUN_LOOKUP.get(m[1]);
    if (!pair) return rest;
    return (value > 1 ? pair.p : pair.s) + m[2];
  }

  function unitLabel(def, value) {
    return value > 1 ? def.plural : def.canon;
  }

  /* ---------- Zeile umrechnen ---------- */

  function scaleLine(line, factor) {
    if (!(factor > 0) || Math.abs(factor - 1) < 1e-9) return line;
    const p = parseLine(line);
    if (p.qty == null) return line;
    const lo = p.qty * factor;
    const hi = p.qtyMax != null ? p.qtyMax * factor : null;
    const ref = hi != null ? hi : lo;
    const unit = p.unit;
    let qtyText;
    let unitText = "";
    let rest = p.rest;

    if (unit && (unit.dim === "mass" || unit.dim === "vol")) {
      const baseHi = ref * unit.f;
      const shown = metricUnitFor(unit.dim, baseHi);
      qtyText = hi != null
        ? metricNumber(lo * unit.f, shown) + "–" + metricNumber(baseHi, shown)
        : metricNumber(baseHi, shown);
      unitText = shown;
    } else {
      qtyText = hi != null ? formatCount(lo) + "–" + formatCount(hi) : formatCount(lo);
      if (unit) unitText = unitLabel(unit, ref);
      else rest = adjustNoun(rest, ref);
    }
    return [p.prefix + qtyText, unitText, rest].filter(Boolean).join(" ");
  }

  /* ---------- Einkaufsliste ---------- */

  const CATEGORIES = [
    "Gemüse & Früchte", "Brot & Backwaren", "Fleisch & Fisch", "Milchprodukte & Eier",
    "Vorrat", "Gewürze & Saucen", "Tiefkühl", "Getränke", "Sonstiges"
  ];
  const CAT = {
    veg: CATEGORIES[0], bread: CATEGORIES[1], meat: CATEGORIES[2], dairy: CATEGORIES[3],
    pantry: CATEGORIES[4], spice: CATEGORIES[5], frozen: CATEGORIES[6], drinks: CATEGORIES[7], other: CATEGORIES[8]
  };

  // Schlüsselwörter: "=x" nur ganzes Wort, "$x" Wortende, sonst Teil des Textes.
  const SPECIAL_RULES = [
    ["backpulver", CAT.pantry], ["butternut", CAT.veg], ["kokosmilch", CAT.pantry]
  ];
  const RULES = [
    [CAT.frozen, ["tiefkühl", "tiefgekühlt", "tk-", "gefrorene", "=eis", "glace", "=pommes", "pommes frites", "fischstäbli", "eiswürfel"]],
    [CAT.spice, [
      "$salz", "=salz", "$pfeffer", "pulver", "curry", "kurkuma", "kümmel", "zimt", "muskat", "nelke", "lorbeer",
      "vanille", "chiliflocken", "cayenne", "gewürz", "bouillon", "brühe", "=fond", "senf", "ketchup", "mayonnaise",
      "=mayo", "soja", "sauce", "sosse", "essig", "balsamico", "$öl", "worcester", "tabasco", "sambal", "pesto",
      "tomatenmark", "passata", "sugo", "harissa", "tahini", "zitronensaft", "limettensaft", "kapern", "cornichon",
      "curry", "paprikapulver", "oregano", "majoran", "safran", "kreuzkümmel", "koriandersamen", "gewürzmischung"
    ]],
    [CAT.pantry, [
      "$mehl", "$zucker", "=zucker", "=reis", "$reis", "pasta", "spaghetti", "penne", "fusilli", "tagliatelle",
      "makkaroni", "lasagne", "nudel", "teigwaren", "gnocchi", "spätzli", "spätzle", "linse", "kichererbse",
      "kidneybohne", "weisse bohne", "weissen bohne", "haferflocken", "hafer", "couscous", "bulgur", "quinoa",
      "polenta", "griess", "stärke", "maizena", "$hefe", "gelatine", "kakao", "schokolade", "honig", "sirup",
      "konfitüre", "marmelade", "nutella", "erdnuss", "mandel", "nüsse", "$nuss", "pinienkerne", "sonnenblumenkerne",
      "kürbiskerne", "sesam", "rosinen", "sultaninen", "datteln", "trockenfrüchte", "cornflakes", "müesli",
      "thon", "tunfisch", "sardinen", "anchovis", "oliven", "=mais", "pelati", "gehackte tomaten", "dosentomaten",
      "konserve", "kokosmilch", "leinsamen", "chia", "paniermehl"
    ]],
    [CAT.drinks, ["$saft", "$wein", "bier", "cola", "limonade", "kaffee", "=tee", "$tee", "prosecco", "sekt", "schorle", "=rum", "wodka", "whisky", "likör"]],
    [CAT.dairy, [
      "milch", "rahm", "nidle", "quark", "joghurt", "jogurt", "$butter", "käse", "=ei", "=eier", "eigelb", "eiweiss",
      "mozzarella", "parmesan", "gruyère", "gruyere", "emmentaler", "feta", "ricotta", "mascarpone", "frischkäse",
      "crème fraîche", "creme fraiche", "schmand", "kefir", "sbrinz", "raclette", "halloumi", "cheddar", "ziger",
      "margarine", "drink", "burrata", "tofu"
    ]],
    [CAT.meat, [
      "poulet", "hähnchen", "huhn", "hühner", "pute", "truthahn", "ente", "rindfleisch", "=rind", "rinds", "schwein",
      "hackfleisch", "gehacktes", "hackbraten", "speck", "schinken", "wurst", "würstli", "wienerli", "cervelat",
      "lamm", "kalb", "fleisch", "fisch", "lachs", "forelle", "crevetten", "garnelen", "geschnetzeltes", "entrecôte",
      "steak", "salami", "bündnerfleisch", "chorizo", "mortadella", "filet", "=lardo", "gnagi", "kassler"
    ]],
    [CAT.bread, [
      "brot", "brötchen", "zopf", "gipfeli", "toast", "baguette", "tortilla", "=wrap", "=wraps", "pita", "teig",
      "semmel", "weggli", "laugen", "croissant", "fladen", "naan", "biskuit", "zwieback", "croutons", "knäcke", "=bun", "=buns"
    ]],
    [CAT.veg, [
      "tomate", "rüebli", "karotte", "möhre", "peperoni", "paprika", "zwiebel", "knoblauch", "lauch", "sellerie",
      "kartoffel", "kürbis", "zucchetti", "zucchini", "aubergine", "gurke", "salat", "spinat", "broccoli", "brokkoli",
      "$kohl", "kohlrabi", "fenchel", "mangold", "spargel", "erbsen", "bohnen", "champignon", "pilz", "eierschwämme",
      "rucola", "radiesli", "randen", "rande", "ingwer", "chili", "peperoncini", "schalotte", "petersilie", "basilikum",
      "schnittlauch", "koriander", "dill", "minze", "rosmarin", "thymian", "salbei", "kerbel", "=kräuter", "$kräuter",
      "kresse", "sprossen", "apfel", "äpfel", "birne", "banane", "orange", "zitrone", "limette", "erdbeere", "himbeere",
      "heidelbeere", "beeren", "traube", "kirsche", "pfirsich", "aprikose", "mango", "ananas", "melone", "avocado",
      "kiwi", "pflaume", "zwetschge", "feige", "granatapfel", "frühlingszwiebel", "maiskolben", "süsskartoffel", "gemüse", "früchte", "obst"
    ]]
  ];

  function categorize(name) {
    const lower = String(name || "").toLowerCase().replace(/ß/g, "ss");
    const words = lower.split(/[^a-zäöüéèàç]+/).filter(Boolean);
    const hit = (kw) => {
      if (kw[0] === "=") return words.includes(kw.slice(1));
      if (kw[0] === "$") return words.some((w) => w.endsWith(kw.slice(1)));
      return lower.includes(kw);
    };
    for (const [kw, cat] of SPECIAL_RULES) if (hit(kw)) return cat;
    for (const [cat, list] of RULES) if (list.some(hit)) return cat;
    return CAT.other;
  }

  function stemWord(w) {
    const pair = NOUN_LOOKUP.get(w.charAt(0).toUpperCase() + w.slice(1));
    if (pair) return pair.s.toLowerCase();
    if (/(eln|ern)$/.test(w)) return w.slice(0, -1);
    if (w.length > 5 && w.endsWith("en")) return w.slice(0, -1);
    return w;
  }
  function stemOf(name) {
    const words = String(name).toLowerCase().replace(/ß/g, "ss").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "";
    words[words.length - 1] = stemWord(words[words.length - 1]);
    return words.join(" ");
  }

  const RE_DESCRIPTOR = /^(fein|grob|gehackt|gehackte|geschnitten|geschnittene|gerieben|geriebene|gewürfelt|gemahlen|frisch gemahlen|gesiebt|weich|kalt|warm|geschält|ohne|mit|in|nach|zum|zur|bei|ca|evtl|optional|nur|und|oder)\b/i;

  function cleanName(str) {
    let s = String(str || "");
    s = s.replace(/\([^)]*\)/g, " ").replace(/\(.*$/, " ");
    s = s.split(",")[0];
    s = s.replace(/\s+(nach|zum|zur|zu|für|aus|ca\.?|etwa|evtl\.?|optional|bei)\b.*$/i, "");
    s = s.replace(/^(etwas|wenig|ein wenig|einige|ein paar|eine Handvoll)\s+/i, "");
    s = s.replace(/^(frische[nrms]?|frisch)\s+/i, "");
    s = s.replace(/\s+/g, " ").replace(/[.;:]+$/, "").trim();
    return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
  }

  function splitNumberless(line) {
    const cleaned = String(line).replace(/\([^)]*\)/g, " ");
    return cleaned
      .split(",")
      .map((part) => part.trim())
      .filter((part) => part && !RE_DESCRIPTOR.test(part))
      .map(cleanName)
      .filter(Boolean);
  }

  // Eine Zutatenzeile -> Einträge für die Einkaufsliste
  function extractItems(line, factor) {
    const p = parseLine(line);
    if (p.qty == null) {
      return splitNumberless(line).map((name) => ({ name, stem: stemOf(name), dim: "none", qty: null, unit: null }));
    }
    const name = cleanName(p.rest);
    if (!name) return [];
    const ref = (p.qtyMax != null ? p.qtyMax : p.qty) * factor;
    const unit = p.unit;
    if (unit && (unit.dim === "mass" || unit.dim === "vol")) {
      return [{ name, stem: stemOf(name), dim: unit.dim, qty: ref * unit.f, unit: null }];
    }
    return [{
      name, stem: stemOf(name), dim: unit ? unit.dim : "pc", qty: ref,
      unit: unit && unit.dim !== "pc" ? unit : null
    }];
  }

  function linesOf(text) {
    return String(text || "").split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  }

  function formatTotal(entry) {
    if (entry.dim === "none") return "";
    if (entry.dim === "mass" || entry.dim === "vol") return formatMetric(entry.dim, entry.qty);
    const n = formatCount(entry.qty);
    return entry.unit ? n + " " + unitLabel(entry.unit, entry.qty) : n;
  }

  /* recipes: Liste der Rezepte; selection: {rezeptId: Personen}; overrides: {stem: Kategorie} */
  function buildShoppingList(recipes, selection, overrides) {
    const map = new Map();
    for (const r of recipes) {
      const persons = Number(selection && selection[r.id]);
      if (!(persons > 0)) continue;
      const base = Number(r.servings) > 0 ? Number(r.servings) : 4;
      const factor = persons / base;
      for (const line of linesOf(r.ingredients)) {
        for (const it of extractItems(line, factor)) {
          if (!it.stem) continue;
          const key = it.stem + "|" + it.dim;
          const cur = map.get(key);
          if (cur) {
            if (it.qty != null) cur.qty = (cur.qty || 0) + it.qty;
          } else {
            map.set(key, { key, stem: it.stem, name: it.name, dim: it.dim, qty: it.qty, unit: it.unit });
          }
        }
      }
    }
    // "Salz nach Belieben" entfällt, wenn dieselbe Zutat schon mit Menge da ist
    const numberedStems = new Set();
    for (const e of map.values()) if (e.dim !== "none") numberedStems.add(e.stem);
    for (const [key, e] of Array.from(map.entries())) {
      if (e.dim === "none" && numberedStems.has(e.stem)) map.delete(key);
    }
    const groupsByCat = new Map();
    for (const e of map.values()) {
      const category = (overrides && CATEGORIES.includes(overrides[e.stem]) && overrides[e.stem]) || categorize(e.name);
      const item = {
        key: e.key,
        stem: e.stem,
        name: e.dim === "pc" && e.qty != null ? adjustNoun(e.name, e.qty) : e.name,
        text: formatTotal(e),
        category,
        auto: categorize(e.name),
        rawName: e.name,
        dim: e.dim,
        qty: e.qty,
        unitDef: e.unit
      };
      if (!groupsByCat.has(category)) groupsByCat.set(category, []);
      groupsByCat.get(category).push(item);
    }
    const groups = [];
    for (const category of CATEGORIES) {
      const items = groupsByCat.get(category);
      if (items && items.length) {
        items.sort((a, b) => a.name.localeCompare(b.name, "de"));
        groups.push({ category, items });
      }
    }
    return groups;
  }

  /* ---------- «Habe ich schon» (Mengen, die schon zuhause sind) ---------- */
  // have: { schlüssel: Menge } mit dem Schlüssel «stamm|gruppe» einer Einkaufszeile.
  // Mengen in Basiseinheit: g (Gewicht), ml (Volumen), sonst Anzahl der jeweiligen Einheit.
  // Bei Zutaten ohne Menge steht 1 für «habe ich».

  function roundCount(v) {
    if (!(v > 0)) return 0;
    if (v >= 10) return Math.round(v);
    if (v >= 4) return Math.max(0.5, roundStep(v, 0.5));
    const frac = v - Math.floor(v);
    if (Math.abs(frac - 1 / 3) < 0.04) return Math.floor(v) + 1 / 3;
    if (Math.abs(frac - 2 / 3) < 0.04) return Math.floor(v) + 2 / 3;
    return Math.max(0.25, roundStep(v, 0.25));
  }

  // Die Menge, so wie sie in der Liste gerundet angezeigt wird (in Basiseinheit)
  function needShown(item) {
    if (item.dim === "none" || item.qty == null) return 0;
    let v;
    if (item.dim === "mass" || item.dim === "vol") {
      switch (metricUnitFor(item.dim, item.qty)) {
        case "g": v = roundMassG(item.qty); break;
        case "kg": v = Math.max(0.05, roundStep(item.qty / 1000, 0.05)) * 1000; break;
        case "ml": v = Math.max(5, roundStep(item.qty, 5)); break;
        case "dl": v = roundDl(item.qty / 100) * 100; break;
        default: v = Math.max(0.05, roundStep(item.qty / 1000, 0.05)) * 1000; // l
      }
    } else {
      v = roundCount(item.qty);
    }
    return Math.round(v * 1e6) / 1e6;
  }

  function unitFactor(name) {
    const def = UNIT_BY_NAME.get(String(name || "").toLowerCase());
    return def ? def.f : 1;
  }

  // Zahl aus einem Eingabefeld lesen: «100», «1,5», «½», «1 1/2». Sonst null.
  function parseAmount(text) {
    const s = String(text == null ? "" : text).trim();
    if (!s) return null;
    const n = readNumber(s);
    if (!n || n.len !== s.length || !(n.value >= 0) || !isFinite(n.value)) return null;
    return n.value;
  }

  // Eingegebene Menge in einer Einheit (g, kg, ml, dl, l, Stück ...) -> Basiseinheit
  function haveToBase(item, value, unitName) {
    if (item.dim === "mass" || item.dim === "vol") return value * unitFactor(unitName);
    return value;
  }

  // Basiseinheit -> Zahl in der gewählten Einheit, als Text mit Dezimalkomma
  function haveInUnit(item, base, unitName) {
    const v = item.dim === "mass" || item.dim === "vol" ? base / unitFactor(unitName) : base;
    return fmtDec(v);
  }

  function formatAmount(item, base) {
    if (item.dim === "none") return "";
    if (item.dim === "mass" || item.dim === "vol") return formatMetric(item.dim, base);
    const n = formatCount(base);
    const def = item.unitDef;
    return def ? n + " " + unitLabel(def, base) : n;
  }

  // Einheiten, die im Eingabefeld zur Wahl stehen, und die vorgewählte
  function haveUnits(item) {
    if (item.dim === "mass") return { options: ["g", "kg"], selected: metricUnitFor("mass", needShown(item)) };
    if (item.dim === "vol") {
      const shown = metricUnitFor("vol", needShown(item));
      return { options: ["ml", "dl", "l"], selected: shown };
    }
    const def = item.unitDef;
    return { options: [], selected: def ? def.canon : "Stück" };
  }

  /* groups: Ergebnis von buildShoppingList. Gibt zurück:
     groups: noch zu kaufende Zeilen (mit reduzierter Menge), home: Zeilen, die schon zuhause sind,
     items: alle Zeilen mit den Zusatzfeldern. Die Eingabe wird nicht verändert. */
  function applyHave(groups, have) {
    const open = [];
    const home = [];
    const all = [];
    for (const g of groups) {
      const items = [];
      for (const src of g.items) {
        const it = Object.assign({}, src);
        const h = have && Number(have[it.key]) > 0 ? Number(have[it.key]) : 0;
        it.haveQty = h;
        it.totalText = src.text;
        it.reduced = false;
        it.atHome = false;
        if (h > 0) {
          if (it.dim === "none") {
            it.atHome = true;
          } else {
            const need = needShown(it);
            const rem = Math.round((need - h) * 1e6) / 1e6;
            if (rem <= 1e-6) {
              it.atHome = true;
              it.haveText = formatAmount(it, h);
            } else {
              it.reduced = true;
              it.remaining = rem;
              it.text = formatAmount(it, rem);
              it.haveText = formatAmount(it, h);
              if (it.dim === "pc") it.name = adjustNoun(it.rawName, rem);
            }
          }
        }
        all.push(it);
        if (it.atHome) home.push(it);
        else items.push(it);
      }
      if (items.length) open.push({ category: g.category, items });
    }
    return { groups: open, home, items: all };
  }

  /* ---------- Rezepttext (von einer Webseite kopiert) aufteilen ---------- */

  const RE_ENTITY = /&nbsp;|&amp;|&lt;|&gt;|&quot;|&#39;|&apos;/gi;
  const ENTITY_MAP = { "&nbsp;": " ", "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'", "&apos;": "'" };

  function stripHtml(raw) {
    return String(raw || "")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<\/(p|div|li|h[1-6]|tr|section|article|blockquote|figcaption)>/gi, "\n")
      .replace(/<li[^>]*>/gi, "\n- ")
      .replace(/<[^>]+>/g, " ")
      .replace(RE_ENTITY, (m) => ENTITY_MAP[m.toLowerCase()] || " ")
      .replace(/\u00a0/g, " ");
  }

  function splitLines(raw) {
    return stripHtml(raw)
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((l) => l.replace(/[ \t]+/g, " ").trim())
      .filter(Boolean);
  }

  function stripPrefix(line) {
    return String(line)
      .replace(/^[\s>*•·●○◦▪▫–—\-]+/, "")
      .replace(/^(schritt|step)\s*\d+\s*[:.)\-]?\s+/i, "")
      .replace(/^\(?\d+[.)]\s+/, "")
      .replace(/^\d+\s*[-–—:]\s+/, "")
      .replace(/^\[\s?[x ]\s?\]\s+/i, "")
      .trim();
  }

  const RE_ING_HEAD = /^(zutaten(?:liste)?(?:\s+für\b.*)?|du brauchst|was du brauchst|(?:die\s+)?einkaufsliste|ingredients?(?:\s+(?:for|to serve|serves)\b.*)?|you(?:'ll| will) need|what you(?:'ll| will) need)\s*:?\s*$/i;
  const RE_STEP_HEAD = /^(zubereitung(?:sschritte)?|anleitung|so geht'?s|so geht es|so wird'?s gemacht|und so (?:wird'?s|wird es) gemacht|arbeitsschritte|zubereiten|steps?|instructions?|directions?|method|preparation|how to(?: make it| make| cook)?)\s*:?\s*$/i;
  const RE_SERVINGS = [
    /zutaten\s+für\s+(\d+)/i,
    /(?:für|for)\s+(?:ca\.?\s+|circa\s+|etwa\s+)?(\d+)\s+(?:personen|portionen|people|servings?|portions?)\b/i,
    /(\d+)\s+(?:personen|portionen|servings?|portions?)\b/i,
    /(?:serves|servings?|yield|portionen|personen)\s*:?\s*(\d+)/i,
    /ingredients?\s+(?:for|to serve)\s+(\d+)/i
  ];
  const RE_JUNK = /^(werbung|advertisement|advert|sponsored|anzeige|anzeigen|drucken|print(?:\s+recipe)?|teilen|share(?:\s+this)?|speichern|save(?:\s+recipe)?|pin it|pinterest|facebook|instagram|newsletter|mehr anzeigen|show more|weniger anzeigen|read more|weiterlesen|jump to recipe|zum rezept|zum inhaltsverzeichnis|startseite|home|video|rezeptvideo|bewerten|kommentare?|comments?|nährwerte?|kalorienangaben|schwierigkeit|difficulty|zubereitungszeit|arbeitszeit|backzeit|kochzeit|ruhezeit|gesamtzeit|prep(?:aration)? time|cook time|total time|author\b|rezept von\b|©.*|cookie(?:s|-hinweis)?|datenschutz|agb|impressum|imprint|all rights reserved)\s*:?\s*$/i;
  const RE_JUNKISH = /^(?:★|☆|⭐|\d+(?:[.,]\d+)?\s*(?:von|\/|out of)\s*5(?:\s*sternen?)?|\d+\s*(?:bewertungen|votes?|ratings?|kommentare|comments)|\d+\s*(?:[-–]\s*\d+\s*)?(?:min(?:uten)?|std\.?|stunden|hours?|hrs?|kcal|kalorien)\b|zeit\s*:?\s*\d|(?:prep|cook|total|arbeits|zubereitungs|back|koch|ruhe|gesamt)zeit\b.*\d|pro portion\b.*(?:kcal|kalorien)|\d+\s*(?:likes?|aufrufe|views))\s*\.?$/i;
  const RE_EN_ING = /^(?:a|an)\s+(?:pinch|handful|dash|clove|slice|can|bunch|splash)\b/i;

  function headingKind(line) {
    const s = stripPrefix(line);
    if (RE_ING_HEAD.test(s)) return "ingredients";
    if (RE_STEP_HEAD.test(s)) return "instructions";
    return null;
  }

  function servingsOf(line) {
    const s = stripPrefix(line);
    for (const re of RE_SERVINGS) {
      const m = re.exec(s);
      if (m) {
        const n = Number(m[1]);
        if (n >= 1 && n <= 99) return n;
      }
    }
    return null;
  }

  function isJunk(line) {
    const s = stripPrefix(line);
    if (!s) return true;
    if (RE_JUNK.test(s) || RE_JUNKISH.test(s)) return true;
    if (/^https?:\/\//i.test(s) && s.split(/\s+/).length === 1) return true;
    return false;
  }

  function isIngredientLine(line) {
    const s = stripPrefix(line);
    if (!s) return false;
    if (parseLine(s).qty != null) return true;
    if (RE_EN_ING.test(s)) return true;
    return false;
  }

  function looksLikeTitle(line) {
    const s = stripPrefix(line);
    if (!s || s.length > 80) return false;
    if (isIngredientLine(s) || headingKind(s) || servingsOf(s) != null || isJunk(s)) return false;
    if (/[.!?]{1} /.test(s)) return false;
    return true;
  }

  function cleanTitle(line) {
    let s = stripPrefix(line);
    s = s.replace(/^(rezept|recipe)\s*[:\-–—]\s*/i, "");
    s = s.replace(/\s+[\-|–—|]\s+(betty bossi|swissmilk|fooby|migusto|allrecipes|bbc good food).*$/i, "");
    s = s.replace(/\s+/g, " ").trim();
    if (s.length > 200) s = s.slice(0, 200).trim();
    return s;
  }

  function parseRecipeText(raw) {
    const original = String(raw || "").trim();
    const empty = { title: "", servings: null, ingredients: "", instructions: "", weak: true };
    if (!original) return empty;

    const lines = splitLines(original);
    const kept = [];
    let servings = null;
    for (const line of lines) {
      const n = servingsOf(line);
      if (n != null && servings == null) servings = n;
      if (isJunk(line)) continue;
      const kind = headingKind(line);
      if (n != null && !kind && !isIngredientLine(line) && stripPrefix(line).length < 40) continue;
      kept.push(line);
    }

    let title = "";
    const firstHead = kept.findIndex((l) => headingKind(l));
    const search = firstHead === -1 ? kept : kept.slice(0, firstHead);
    for (const line of search) {
      if (looksLikeTitle(line)) {
        title = cleanTitle(line);
        break;
      }
    }

    const used = new Set();
    if (title) {
      const idx = kept.findIndex((l) => cleanTitle(l) === title || stripPrefix(l) === title);
      if (idx !== -1) used.add(idx);
    }

    let ingStart = -1;
    let stepStart = -1;
    for (let i = 0; i < kept.length; i++) {
      const k = headingKind(kept[i]);
      if (k === "ingredients" && ingStart === -1) ingStart = i;
      if (k === "instructions" && stepStart === -1) stepStart = i;
    }

    const ingredients = [];
    const instructions = [];

    function takeRange(from, to, into, mode) {
      for (let i = from; i < to; i++) {
        if (used.has(i)) continue;
        if (headingKind(kept[i])) continue;
        const s = stripPrefix(kept[i]);
        if (!s) continue;
        if (mode === "ingredients") {
          into.push(s);
        } else if (mode === "instructions") {
          into.push(s);
        }
      }
    }

    if (ingStart !== -1 || stepStart !== -1) {
      const ends = [kept.length];
      if (ingStart !== -1) ends.push(ingStart);
      if (stepStart !== -1) ends.push(stepStart);
      if (ingStart !== -1) {
        const end = Math.min(...ends.filter((e) => e > ingStart));
        takeRange(ingStart + 1, end, ingredients, "ingredients");
      }
      if (stepStart !== -1) {
        const end = Math.min(...ends.filter((e) => e > stepStart));
        takeRange(stepStart + 1, end, instructions, "instructions");
      }
      // Text vor der ersten Überschrift, der wie Zutaten aussieht (falls keine Zutaten-Überschrift da war)
      if (ingStart === -1) {
        const pre = stepStart === -1 ? kept.length : stepStart;
        for (let i = 0; i < pre; i++) {
          if (used.has(i) || headingKind(kept[i])) continue;
          if (isIngredientLine(kept[i])) ingredients.push(stripPrefix(kept[i]));
        }
      }
    } else {
      // Ohne Überschriften: Mengen-/Listenblock, danach Schritte
      let i = 0;
      while (i < kept.length && used.has(i)) i++;
      // eventuelle Einleitung überspringen
      while (i < kept.length && !isIngredientLine(kept[i]) && !/^\d+[.)]/.test(kept[i]) && !/^(schritt|step)\s*\d+/i.test(kept[i])) {
        i++;
      }
      while (i < kept.length && (isIngredientLine(kept[i]) || (/^[\-•*·–—]/.test(kept[i]) && !/^\d+[.)]/.test(kept[i])))) {
        ingredients.push(stripPrefix(kept[i]));
        i++;
      }
      while (i < kept.length) {
        if (!used.has(i) && !headingKind(kept[i])) instructions.push(stripPrefix(kept[i]));
        i++;
      }
    }

    const weak = !title || (ingredients.length < 2 && instructions.length < 2);
    return {
      title,
      servings,
      ingredients: ingredients.join("\n"),
      instructions: instructions.join("\n"),
      weak
    };
  }

  const api = {
    CATEGORIES, parseLine, scaleLine, formatCount, formatMetric, categorize, stemOf,
    extractItems, buildShoppingList, linesOf, cleanName, parseRecipeText,
    applyHave, needShown, parseAmount, haveToBase, haveInUnit, haveUnits, formatAmount
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RezepteLib = api;
})(typeof self !== "undefined" ? self : this);
