/* Gemeinsame Sync-Logik für App und Server (Cloudflare Worker).
   Regeln:
   - Pro Rezept gewinnt die neuere Fassung (updatedAt), "last write wins".
   - Gelöschte Rezepte werden als Löschmarker (Tombstone: id -> Zeitpunkt) gemerkt.
     Ein Rezept verschwindet nur, wenn der Löschmarker NEUER ist als die letzte Änderung.
     Wird ein Rezept nach dem Löschen nochmals geändert, bleibt es erhalten.
   - Fotos werden nie synchronisiert (bleiben im Browser). */
(function (root) {
  "use strict";

  const LIMITS = {
    title: 200,
    text: 20000,
    noteText: 5000,
    notes: 200,
    url: 500,
    recipes: 3000
  };

  function isIsoDate(s) {
    return typeof s === "string" && s.length <= 40 && !isNaN(Date.parse(s));
  }

  function time(s) {
    const t = Date.parse(s);
    return isNaN(t) ? 0 : t;
  }

  function cleanUrl(value) {
    let s = String(value == null ? "" : value).trim();
    if (!s || s.length > LIMITS.url) return "";
    if (/^(javascript|data|file|vbscript):/i.test(s)) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = "https://" + s;
    try {
      const u = new URL(s);
      if (u.protocol !== "http:" && u.protocol !== "https:") return "";
      if (!u.hostname || !u.hostname.includes(".")) return "";
      return u.href;
    } catch (err) {
      return "";
    }
  }

  function cleanServings(value) {
    const n = Math.round(Number(value));
    return n >= 1 && n <= 99 ? n : 4;
  }

  // Bringt ein Rezept in die gemeinsame Form (ohne Fotos). Gibt null zurück, wenn es unbrauchbar ist.
  function normalizeSyncRecipe(r, nowIso) {
    if (!r || typeof r !== "object") return null;
    const id = typeof r.id === "string" ? r.id.trim() : "";
    const title = String(r.title || "").trim().slice(0, LIMITS.title);
    if (!id || id.length > 100 || !title) return null;
    const now = nowIso || new Date().toISOString();
    const notes = [];
    if (Array.isArray(r.notes)) {
      for (const n of r.notes.slice(0, LIMITS.notes)) {
        if (!n || typeof n !== "object") continue;
        const text = String(n.text || "").trim().slice(0, LIMITS.noteText);
        if (!text) continue;
        notes.push({
          id: typeof n.id === "string" && n.id ? n.id.slice(0, 100) : "n-" + Math.random().toString(36).slice(2, 12),
          date: isIsoDate(n.date) ? n.date : now,
          text
        });
      }
    }
    return {
      id,
      title,
      servings: cleanServings(r.servings),
      ingredients: String(r.ingredients == null ? "" : r.ingredients).replace(/\r\n?/g, "\n").slice(0, LIMITS.text),
      instructions: String(r.instructions == null ? "" : r.instructions).replace(/\r\n?/g, "\n").slice(0, LIMITS.text),
      notes,
      sourceUrl: cleanUrl(r.sourceUrl),
      createdAt: isIsoDate(r.createdAt) ? r.createdAt : now,
      updatedAt: isIsoDate(r.updatedAt) ? r.updatedAt : now
    };
  }

  function cleanDeleted(obj) {
    const out = {};
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      for (const id of Object.keys(obj)) {
        if (id && id.length <= 100 && isIsoDate(obj[id])) out[id] = obj[id];
      }
    }
    return out;
  }

  function sameRecipe(a, b) {
    return JSON.stringify(a) === JSON.stringify(b);
  }

  /* Führt zwei Stände zusammen. a = "mein" Stand, b = der andere.
     Bei exakt gleichem updatedAt bleibt a.
     Rückgabe: { recipes, deleted, changedA, changedB, stats } wobei
     changedA = Ergebnis weicht von a ab (a muss gespeichert werden),
     stats zählt, was sich gegenüber a geändert hat. */
  function mergeDocs(a, b) {
    const recA = new Map();
    const recB = new Map();
    for (const r of (a && a.recipes) || []) if (r && r.id) recA.set(r.id, r);
    for (const r of (b && b.recipes) || []) if (r && r.id) recB.set(r.id, r);
    const delA = cleanDeleted(a && a.deleted);
    const delB = cleanDeleted(b && b.deleted);

    const ids = new Set([...recA.keys(), ...recB.keys(), ...Object.keys(delA), ...Object.keys(delB)]);
    const recipes = [];
    const deleted = {};
    const stats = { added: 0, updated: 0, removed: 0 };
    let changedA = false;
    let changedB = false;

    for (const id of ids) {
      const ra = recA.get(id) || null;
      const rb = recB.get(id) || null;
      let winner = ra;
      if (rb && (!ra || time(rb.updatedAt) > time(ra.updatedAt))) winner = rb;
      const tA = delA[id] || null;
      const tB = delB[id] || null;
      const tomb = tA && tB ? (time(tB) > time(tA) ? tB : tA) : tA || tB;

      let finalRecipe = winner;
      let finalTomb = null;
      if (tomb && (!winner || time(tomb) >= time(winner.updatedAt))) {
        finalRecipe = null;
        finalTomb = tomb;
      }

      if (finalRecipe) recipes.push(finalRecipe);
      if (finalTomb) deleted[id] = finalTomb;

      // Abweichung gegenüber a
      if (finalRecipe) {
        if (!ra) { stats.added++; changedA = true; }
        else if (finalRecipe !== ra && !sameRecipe(finalRecipe, ra)) { stats.updated++; changedA = true; }
      } else if (ra) {
        stats.removed++;
        changedA = true;
      }
      if ((finalTomb || null) !== (tA || null)) changedA = true;

      // Abweichung gegenüber b
      if (finalRecipe) {
        if (!rb || (finalRecipe !== rb && !sameRecipe(finalRecipe, rb))) changedB = true;
      } else if (rb) changedB = true;
      if ((finalTomb || null) !== (tB || null)) changedB = true;
    }

    return { recipes, deleted, changedA, changedB, stats };
  }

  const api = { LIMITS, normalizeSyncRecipe, cleanDeleted, mergeDocs, cleanUrl, isIsoDate };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RezepteSync = api;
})(typeof self !== "undefined" ? self : this);
