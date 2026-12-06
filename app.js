(() => {
  "use strict";

  const Lib = window.RezepteLib;
  const SyncCore = window.RezepteSync;

  const STORAGE_KEY = "rezepte-v2";
  const LEGACY_KEY = "rezepte-v1";
  const STORAGE_VERSION = 2;
  const DEFAULT_SERVINGS = 4;
  const PHOTO_MAX_SIDE = 1280;
  const PHOTO_QUALITY = 0.8;
  const SYNC_KEY = "rezepte-sync-v1";
  const SYNC_DEBOUNCE_MS = 1500;
  const SYNC_TIMEOUT_MS = 20000;

  const appEl = document.getElementById("app");
  const dialogRoot = document.getElementById("dialog-root");
  const toastEl = document.getElementById("toast");

  let toastTimer = 0;
  let renderToken = 0;
  let viewServings = { id: null, value: DEFAULT_SERVINGS };
  let formDraft = null;

  /* ---------- Hilfsfunktionen ---------- */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  const linesOf = Lib.linesOf;

  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "r-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
  }

  function nowIso() {
    return new Date().toISOString();
  }

  function formatLocalDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return y + "-" + m + "-" + d;
  }

  function formatNoteDate(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const date = d.toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" });
    const time = d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
    return date + " · " + time;
  }

  function pluralZutaten(count) {
    if (count === 0) return "Keine Zutaten angegeben";
    if (count === 1) return "1 Zutat";
    return count + " Zutaten";
  }

  function personsLabel(n) {
    return n === 1 ? "1 Person" : n + " Personen";
  }

  function cleanServings(value) {
    const n = Math.round(Number(value));
    return n >= 1 && n <= 99 ? n : DEFAULT_SERVINGS;
  }

  function cleanSourceUrl(value) {
    let s = String(value == null ? "" : value).trim();
    if (!s) return "";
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

  /* ---------- Speicher (localStorage) ---------- */

  function cleanNotes(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    for (const n of list) {
      if (!n || typeof n !== "object") continue;
      const text = String(n.text || "").trim();
      if (!text) continue;
      const date = typeof n.date === "string" && !isNaN(new Date(n.date).getTime()) ? n.date : nowIso();
      out.push({ id: typeof n.id === "string" && n.id ? n.id : newId(), date, text });
    }
    return out;
  }

  function normalizeRecipe(r) {
    return {
      id: typeof r.id === "string" && r.id.trim() ? r.id.trim() : newId(),
      title: String(r.title || "").trim(),
      servings: cleanServings(r.servings),
      ingredients: String(r.ingredients == null ? "" : r.ingredients),
      instructions: String(r.instructions != null ? r.instructions : r.zubereitung != null ? r.zubereitung : ""),
      notes: cleanNotes(r.notes),
      photos: Array.isArray(r.photos) ? r.photos.filter((x) => typeof x === "string" && x) : [],
      sourceUrl: cleanSourceUrl(r.sourceUrl),
      createdAt: typeof r.createdAt === "string" ? r.createdAt : nowIso(),
      updatedAt: typeof r.updatedAt === "string" ? r.updatedAt : nowIso()
    };
  }

  function cleanMap(obj, valueCheck) {
    const out = {};
    if (obj && typeof obj === "object" && !Array.isArray(obj)) {
      for (const key of Object.keys(obj)) {
        if (valueCheck(obj[key])) out[key] = obj[key];
      }
    }
    return out;
  }

  function cleanEinkauf(e) {
    e = e && typeof e === "object" ? e : {};
    return {
      selection: cleanMap(e.selection, (v) => Number(v) >= 1 && Number(v) <= 99),
      checked: cleanMap(e.checked, (v) => v === true),
      overrides: cleanMap(e.overrides, (v) => Lib.CATEGORIES.includes(v)),
      // «Habe ich schon»: Menge in Basiseinheit (g, ml, Stück ...) pro Zutat; ältere Daten haben das Feld nicht
      have: cleanMap(e.have, (v) => typeof v === "number" && isFinite(v) && v > 0 && v < 1e9)
    };
  }

  function emptyStore() {
    return { version: STORAGE_VERSION, recipes: [], einkauf: cleanEinkauf(null) };
  }

  function normalizeStore(data) {
    if (!data || typeof data !== "object" || !Array.isArray(data.recipes)) return null;
    return {
      version: STORAGE_VERSION,
      recipes: data.recipes
        .filter((r) => r && typeof r === "object" && String(r.title || "").trim())
        .map(normalizeRecipe),
      einkauf: cleanEinkauf(data.einkauf)
    };
  }

  function readKey(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      return normalizeStore(JSON.parse(raw));
    } catch (err) {
      console.warn("Konnte Daten nicht lesen (" + key + "):", err);
      return null;
    }
  }

  function loadStore() {
    const current = readKey(STORAGE_KEY);
    if (current) return current;
    // Erste Version der App: Rezepte von "rezepte-v1" übernehmen. Die alten Daten bleiben unverändert liegen.
    const legacy = readKey(LEGACY_KEY);
    if (legacy) {
      saveStore(legacy);
      return legacy;
    }
    return emptyStore();
  }

  function saveStore(store) {
    try {
      const before = localStorage.getItem(STORAGE_KEY);
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: STORAGE_VERSION, recipes: store.recipes, einkauf: store.einkauf })
      );
      onRecipesSaved(before, store.recipes);
      return true;
    } catch (err) {
      console.warn("Speichern fehlgeschlagen:", err);
      showToast("Speichern hat nicht geklappt. Ist der Speicher voll?");
      return false;
    }
  }

  function getRecipes() {
    return loadStore().recipes.slice().sort((a, b) => a.title.localeCompare(b.title, "de-CH"));
  }

  function getRecipe(id) {
    return loadStore().recipes.find((r) => r.id === id) || null;
  }

  function upsertRecipe(recipe) {
    const store = loadStore();
    const index = store.recipes.findIndex((r) => r.id === recipe.id);
    if (index === -1) store.recipes.push(recipe);
    else store.recipes[index] = recipe;
    return saveStore(store);
  }

  function updateRecipe(id, mutate) {
    const store = loadStore();
    const recipe = store.recipes.find((r) => r.id === id);
    if (!recipe) return null;
    mutate(recipe);
    recipe.updatedAt = nowIso();
    return saveStore(store) ? recipe : null;
  }

  function updateEinkauf(mutate) {
    const store = loadStore();
    mutate(store.einkauf, store);
    saveStore(store);
    return store;
  }


  /* ---------- Online-Sync (optional, eigener Server auf Cloudflare) ---------- */
  // Ohne Einstellungen passiert hier nichts: die App arbeitet wie bisher nur im Browser.
  // Synchronisiert werden nur Rezeptdaten (inkl. Notizen), keine Fotos und keine Einkaufsliste.

  let syncState = { running: false, again: false, timer: 0, status: "", lastAttempt: 0 };
  let applyingSync = false;

  function loadSyncCfg() {
    try {
      const raw = JSON.parse(localStorage.getItem(SYNC_KEY) || "null");
      if (!raw || typeof raw.url !== "string" || typeof raw.secret !== "string" || !raw.url || !raw.secret) return null;
      return {
        url: raw.url,
        secret: raw.secret,
        lastSync: typeof raw.lastSync === "string" ? raw.lastSync : "",
        lastError: typeof raw.lastError === "string" ? raw.lastError : "",
        deleted: SyncCore.cleanDeleted(raw.deleted)
      };
    } catch (err) {
      return null;
    }
  }

  function saveSyncCfg(cfg) {
    try {
      localStorage.setItem(SYNC_KEY, JSON.stringify(cfg));
    } catch (err) {
      console.warn("Sync-Einstellungen nicht gespeichert:", err);
    }
  }

  function cleanServerUrl(value) {
    let s = String(value || "").trim().replace(/\/+$/, "");
    if (!s) return "";
    if (!/^[a-z]+:\/\//i.test(s)) s = "https://" + s;
    try {
      const u = new URL(s);
      const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
      if (u.protocol !== "https:" && !(local && u.protocol === "http:")) return "";
      return u.origin + u.pathname.replace(/\/+$/, "");
    } catch (err) {
      return "";
    }
  }

  function recipesFingerprint(raw) {
    try {
      const data = JSON.parse(raw || "null");
      return data && Array.isArray(data.recipes) ? JSON.stringify(data.recipes) : "";
    } catch (err) {
      return "";
    }
  }

  function onRecipesSaved(beforeRaw, recipes) {
    if (applyingSync || !loadSyncCfg()) return;
    if (recipesFingerprint(beforeRaw) === JSON.stringify(recipes)) return; // z. B. nur Einkauf geändert
    scheduleSync();
  }

  function markDeleted(id) {
    const cfg = loadSyncCfg();
    if (!cfg) return;
    cfg.deleted[id] = nowIso();
    saveSyncCfg(cfg);
  }

  function scheduleSync(delay) {
    if (!loadSyncCfg()) return;
    clearTimeout(syncState.timer);
    syncState.timer = setTimeout(() => syncNow({ silent: true }), delay == null ? SYNC_DEBOUNCE_MS : delay);
  }

  async function syncFetch(cfg, path, options) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), SYNC_TIMEOUT_MS) : 0;
    let res;
    try {
      res = await fetch(cfg.url + path, Object.assign({}, options, {
        headers: Object.assign({ Authorization: "Bearer " + cfg.secret }, (options && options.headers) || {}),
        signal: ctrl ? ctrl.signal : undefined,
        cache: "no-store"
      }));
    } catch (err) {
      throw new Error(navigator.onLine === false ? "Du bist offline. Ich versuche es später nochmals." : "Server nicht erreichbar. Stimmt die Adresse? Bist du online?");
    } finally {
      clearTimeout(timer);
    }
    if (res.status === 401) throw new Error("Der geheime Schlüssel stimmt nicht.");
    if (res.status === 403) throw new Error("Der Server erlaubt diese Webseite nicht.");
    if (res.status === 503) throw new Error("Der Server ist gerade beschäftigt. Bitte gleich nochmals versuchen.");
    if (!res.ok) throw new Error("Der Server hat einen Fehler gemeldet (" + res.status + ").");
    try {
      return await res.json();
    } catch (err) {
      throw new Error("Unerwartete Antwort vom Server. Stimmt die Adresse?");
    }
  }

  function toSyncRecipe(r) {
    return SyncCore.normalizeSyncRecipe(r);
  }

  async function syncNow(options) {
    const opts = options || {};
    const cfg = loadSyncCfg();
    if (!cfg) return { ok: false, error: "Online-Sync ist nicht eingerichtet." };
    if (syncState.running) {
      syncState.again = true;
      return { ok: true, queued: true };
    }
    syncState.running = true;
    syncState.lastAttempt = Date.now();
    syncState.status = "running";
    updateSyncStatusEl();
    let result;
    try {
      const sentStore = loadStore();
      const sentJson = JSON.stringify(sentStore.recipes);
      const payload = { recipes: sentStore.recipes.map(toSyncRecipe).filter(Boolean), deleted: cfg.deleted };
      const server = await syncFetch(cfg, "/api/rezepte", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!server || !Array.isArray(server.recipes)) throw new Error("Unerwartete Antwort vom Server.");

      // Mit dem aktuellen Stand zusammenführen (falls sie während des Abgleichs etwas geändert hat)
      const fresh = loadStore();
      const editedMeanwhile = JSON.stringify(fresh.recipes) !== sentJson;
      const freshCfg = loadSyncCfg() || cfg;
      const localById = new Map(fresh.recipes.map((r) => [r.id, r]));
      const localSync = { recipes: fresh.recipes.map(toSyncRecipe).filter(Boolean), deleted: freshCfg.deleted };
      const remote = {
        recipes: server.recipes.map((r) => SyncCore.normalizeSyncRecipe(r)).filter(Boolean),
        deleted: SyncCore.cleanDeleted(server.deleted)
      };
      const merged = SyncCore.mergeDocs(localSync, remote);

      const keepIds = new Set(merged.recipes.map((r) => r.id));
      const removed = fresh.recipes.filter((r) => !keepIds.has(r.id));
      if (merged.changedA) {
        fresh.recipes = merged.recipes.map((r) => {
          const local = localById.get(r.id);
          // Fotos bleiben lokal und hängen an der Rezept-id
          return normalizeRecipe(Object.assign({}, r, { photos: local ? local.photos : [] }));
        });
        for (const r of removed) delete fresh.einkauf.selection[r.id];
        applyingSync = true;
        try {
          saveStore(fresh);
        } finally {
          applyingSync = false;
        }
        for (const r of removed) {
          for (const pid of r.photos) await photoDelete(pid).catch(() => {});
        }
      }
      freshCfg.deleted = merged.deleted;
      freshCfg.lastSync = nowIso();
      freshCfg.lastError = "";
      saveSyncCfg(freshCfg);
      syncState.status = "ok";
      if (editedMeanwhile) syncState.again = true; // Änderungen während des Abgleichs auch noch hochladen
      result = { ok: true, stats: merged.stats, changed: merged.changedA, total: merged.recipes.length };

      const s = merged.stats;
      const parts = [];
      if (s.added) parts.push(s.added === 1 ? "1 neues Rezept" : s.added + " neue Rezepte");
      if (s.updated) parts.push(s.updated === 1 ? "1 Rezept aktualisiert" : s.updated + " Rezepte aktualisiert");
      if (s.removed) parts.push(s.removed === 1 ? "1 Rezept entfernt" : s.removed + " Rezepte entfernt");
      if (parts.length) showToast("Online-Sync: " + parts.join(", ") + ".");
      else if (!opts.silent) showToast("Alles synchronisiert.");
      if (merged.changedA) rerenderAfterSync();
    } catch (err) {
      const message = err && err.message ? err.message : "Synchronisieren hat nicht geklappt.";
      const c = loadSyncCfg();
      if (c) {
        c.lastError = message;
        saveSyncCfg(c);
      }
      syncState.status = "error";
      if (!opts.silent) showToast(message);
      result = { ok: false, error: message };
    } finally {
      syncState.running = false;
      updateSyncStatusEl();
    }
    if (syncState.again) {
      syncState.again = false;
      scheduleSync(300);
    }
    return result;
  }

  function rerenderAfterSync() {
    const route = parseRoute();
    if (dialogRoot.innerHTML) return;
    if (route.name === "list" || route.name === "detail" || route.name === "einkauf" || route.name === "backup") render();
  }

  function formatSyncTime(iso) {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    const today = new Date();
    const time = d.toLocaleTimeString("de-CH", { hour: "2-digit", minute: "2-digit" });
    if (d.toDateString() === today.toDateString()) return "heute, " + time;
    return d.toLocaleDateString("de-CH", { day: "numeric", month: "long", year: "numeric" }) + ", " + time;
  }

  function syncStatusText() {
    const cfg = loadSyncCfg();
    if (!cfg) return { cls: "", text: "Noch nicht eingerichtet. Deine Rezepte sind nur in diesem Browser gespeichert." };
    if (syncState.running) return { cls: "is-busy", text: "Synchronisiere …" };
    if (cfg.lastError) return { cls: "is-error", text: "Letzter Versuch hat nicht geklappt: " + cfg.lastError };
    if (cfg.lastSync) return { cls: "is-ok", text: "Synchronisiert: " + formatSyncTime(cfg.lastSync) + "." };
    return { cls: "", text: "Eingerichtet, noch nicht synchronisiert." };
  }

  function updateSyncStatusEl() {
    const el = document.getElementById("sync-status");
    if (!el) return;
    const st = syncStatusText();
    el.className = "sync-status " + st.cls;
    el.textContent = st.text;
    const btn = document.getElementById("btn-sync-now");
    if (btn) btn.disabled = syncState.running;
  }

  function renderSyncCard() {
    const cfg = loadSyncCfg();
    const st = syncStatusText();
    let host = "";
    if (cfg) {
      try { host = new URL(cfg.url).host; } catch (err) { host = cfg.url; }
    }
    const setupForm =
      '<form class="form sync-form" id="sync-setup-form" novalidate>' +
        '<div class="field">' +
          '<label for="sync-setup-link">Einrichtungs-Link einfügen</label>' +
          '<textarea id="sync-setup-link" name="syncSetupLink" class="sync-setup-input" rows="3" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://…#sync-setup=…"></textarea>' +
          '<p class="hint">Den ganzen Link einfügen, oder nur den Teil nach #sync-setup=. Das Feld wird danach geleert, der Schlüssel bleibt nicht sichtbar.</p>' +
          '<div class="field-error" id="sync-setup-error"></div>' +
        "</div>" +
        '<button type="submit" class="btn btn-primary" id="btn-sync-setup">Verbinden</button>' +
      "</form>";
    const form =
      '<form class="form sync-form" id="sync-form" novalidate' + (cfg ? " hidden" : "") + ">" +
        '<div class="field">' +
          '<label for="sync-url">Server-Adresse</label>' +
          '<input id="sync-url" name="syncUrl" type="url" inputmode="url" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="https://rezepte-cloud.dein-name.workers.dev" maxlength="300">' +
        "</div>" +
        '<div class="field">' +
          '<label for="sync-secret">Geheimer Schlüssel</label>' +
          '<input id="sync-secret" name="syncSecret" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="langer Schlüssel" maxlength="300">' +
          '<p class="hint">Den Schlüssel bekommst du einmal bei der Einrichtung. Er bleibt nur auf diesem Gerät gespeichert.</p>' +
          '<div class="field-error" id="sync-error"></div>' +
        "</div>" +
        '<button type="submit" class="btn btn-primary" id="btn-sync-connect">Speichern und verbinden</button>' +
        (cfg ? '<button type="button" class="btn btn-ghost" id="btn-sync-cancel">Abbrechen</button>' : "") +
      "</form>";
    return (
      '<section class="backup-card" id="sync-card">' +
        "<h2>Online-Sync</h2>" +
        "<p>Gleicht deine Rezepte (mit Notizen, ohne Fotos) mit deinem eigenen Online-Speicher ab. So siehst du sie auf allen Geräten, und Grok Bot oder ChatGPT können Rezepte lesen, hinzufügen und ändern. Löschen kann die KI nicht, das geht nur hier in der App.</p>" +
        (cfg ? '<p class="sync-server">Verbunden mit <strong>' + escapeHtml(host) + "</strong></p>" : "") +
        '<p class="sync-status ' + st.cls + '" id="sync-status" role="status" aria-live="polite">' + escapeHtml(st.text) + "</p>" +
        (cfg
          ? '<div class="sync-actions" id="sync-actions">' +
              '<button type="button" class="btn btn-primary" id="btn-sync-now"' + (syncState.running ? " disabled" : "") + ">Jetzt synchronisieren</button>" +
              '<button type="button" class="btn btn-ghost" id="btn-sync-edit">Einstellungen ändern</button>' +
              '<button type="button" class="btn btn-ghost" id="btn-sync-off">Online-Sync ausschalten</button>' +
            "</div>"
          : "") +
        setupForm +
        form +
      "</section>"
    );
  }

  async function onSubmitSync() {
    const urlInput = document.getElementById("sync-url");
    const secretInput = document.getElementById("sync-secret");
    const errorEl = document.getElementById("sync-error");
    const btn = document.getElementById("btn-sync-connect");
    const url = cleanServerUrl(urlInput.value);
    const secret = String(secretInput.value || "").trim();
    const old = loadSyncCfg();
    const showError = (msg, input) => {
      errorEl.textContent = msg;
      if (input) input.focus();
    };
    if (!url) return showError("Bitte gib die Server-Adresse ein, zum Beispiel https://rezepte-cloud.dein-name.workers.dev", urlInput);
    if (secret.length < 20 && !(old && !secret)) return showError("Der Schlüssel ist zu kurz. Bitte kopiere ihn vollständig.", secretInput);
    errorEl.textContent = "";
    const cfg = { url, secret: secret || old.secret, lastSync: "", lastError: "", deleted: old ? old.deleted : {} };
    btn.disabled = true;
    btn.textContent = "Verbinde …";
    try {
      await syncFetch(cfg, "/api/status", { method: "GET" });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Speichern und verbinden";
      return showError(err.message);
    }
    saveSyncCfg(cfg);
    render();
    const res = await syncNow({ silent: true });
    if (res && res.ok && !res.changed) showToast("Verbunden. Alles synchronisiert.");
  }

  function confirmSyncOff() {
    openDialog({
      title: "Online-Sync ausschalten?",
      text: "Deine Rezepte bleiben in diesem Browser und auf dem Server gespeichert. Es wird nur nicht mehr abgeglichen. Du kannst den Sync jederzeit wieder einschalten.",
      actions: [
        { label: "Abbrechen", className: "btn-ghost" },
        {
          label: "Ausschalten",
          className: "btn-primary",
          onClick: () => {
            clearTimeout(syncState.timer);
            localStorage.removeItem(SYNC_KEY);
            showToast("Online-Sync ist ausgeschaltet.");
            render();
          }
        }
      ]
    });
  }

  /* ---------- Fotos (IndexedDB) ---------- */

  let dbPromise = null;

  function openDb() {
    if (!dbPromise) {
      dbPromise = new Promise((resolve, reject) => {
        if (!window.indexedDB) {
          reject(new Error("no-indexeddb"));
          return;
        }
        const rq = indexedDB.open("rezepte-fotos", 1);
        rq.onupgradeneeded = () => {
          const db = rq.result;
          if (!db.objectStoreNames.contains("photos")) {
            const s = db.createObjectStore("photos", { keyPath: "id" });
            s.createIndex("recipeId", "recipeId");
          }
        };
        rq.onsuccess = () => resolve(rq.result);
        rq.onerror = () => reject(rq.error);
      });
      dbPromise.catch(() => { dbPromise = null; });
    }
    return dbPromise;
  }

  function photoTx(mode, fn) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const t = db.transaction("photos", mode);
          let req;
          try {
            req = fn(t.objectStore("photos"));
          } catch (err) {
            reject(err);
            return;
          }
          t.oncomplete = () => resolve(req ? req.result : undefined);
          t.onerror = () => reject(t.error);
          t.onabort = () => reject(t.error);
        })
    );
  }

  const photoPut = (photo) => photoTx("readwrite", (s) => s.put(photo));
  const photoGet = (id) => photoTx("readonly", (s) => s.get(id));
  const photoDelete = (id) => photoTx("readwrite", (s) => s.delete(id));
  const photoClear = () => photoTx("readwrite", (s) => s.clear());

  async function photosOf(recipe) {
    const found = await Promise.all(recipe.photos.map((id) => photoGet(id).catch(() => null)));
    return found.filter(Boolean);
  }

  function loadImageElement(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("bad-image"));
      };
      img.src = url;
    });
  }

  // Verkleinert auf höchstens 1280 Pixel Seitenlänge und speichert als JPEG (Qualität 0.8)
  async function compressImage(file) {
    let source;
    if (window.createImageBitmap) {
      try {
        source = await createImageBitmap(file, { imageOrientation: "from-image" });
      } catch (err) {
        source = null;
      }
    }
    if (!source) source = await loadImageElement(file);
    const w = source.width || source.naturalWidth;
    const h = source.height || source.naturalHeight;
    if (!w || !h) throw new Error("bad-image");
    const scale = Math.min(1, PHOTO_MAX_SIDE / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    if (source.close) source.close();
    return canvas.toDataURL("image/jpeg", PHOTO_QUALITY);
  }

  /* ---------- Routing ---------- */

  function parseRoute() {
    const hash = (location.hash || "#/").replace(/^#/, "");
    const parts = hash.split("/").filter(Boolean);
    if (parts.length === 0) return { name: "list" };
    if (parts[0] === "neu") return { name: "form", id: null };
    if (parts[0] === "einfuegen") return { name: "paste" };
    if (parts[0] === "backup") return { name: "backup" };
    if (parts[0] === "einkauf") return { name: "einkauf" };
    if (parts[0] === "rezept" && parts[1]) return { name: "detail", id: decodeURIComponent(parts[1]) };
    if (parts[0] === "bearbeiten" && parts[1]) return { name: "form", id: decodeURIComponent(parts[1]) };
    return { name: "list" };
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  /* ---------- Rahmen: Kopfzeile, Tabs, Toast, Dialoge ---------- */

  function iconBack() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.5 5.5 8.5 12l7 6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function iconBook() {
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 5.5A2.5 2.5 0 0 1 7.5 3H19v15H7.5A2.5 2.5 0 0 0 5 20.5v-15Zm0 15A2.5 2.5 0 0 0 7.5 23H19v-5" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function iconCart() {
    return '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M3 4h2.4l2.1 11h10.2l1.8-8H6.2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="9" cy="19.5" r="1.4" fill="currentColor"/><circle cx="17" cy="19.5" r="1.4" fill="currentColor"/></svg>';
  }
  function iconMove() {
    return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M8 4v16m0 0-3-3m3 3 3-3M16 20V4m0 0-3 3m3-3 3 3" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }
  function brandMark() {
    return '<img class="brand-mark" src="./icons/icon-192.png" width="32" height="32" alt="">';
  }

  function activeTab() {
    const route = parseRoute();
    return route.name === "einkauf" ? "einkauf" : "rezepte";
  }

  function renderTopbar(options) {
    const { back, right, nav, wide } = options || {};
    const tab = activeTab();
    return (
      '<header class="topbar">' +
        '<div class="wrap' + (wide ? " wrap-wide" : "") + ' topbar-inner">' +
          (back
            ? '<button class="icon-btn" type="button" data-go="' + escapeHtml(back) + '" aria-label="Zurück">' + iconBack() + "</button>"
            : "") +
          '<a class="brand" href="#/" data-link>' +
            brandMark() +
            '<span class="brand-title">Meine Rezepte</span>' +
          "</a>" +
          (nav
            ? '<nav class="topnav" aria-label="Hauptmenü">' +
                '<a class="topnav-link' + (tab === "rezepte" ? " is-active" : "") + '" href="#/" data-link>Rezepte</a>' +
                '<a class="topnav-link' + (tab === "einkauf" ? " is-active" : "") + '" href="#/einkauf" data-link>Einkauf</a>' +
              "</nav>"
            : "") +
          (right || "") +
        "</div>" +
      "</header>"
    );
  }

  function renderTabbar() {
    const tab = activeTab();
    return (
      '<nav class="tabbar" aria-label="Hauptmenü">' +
        '<a class="tab' + (tab === "rezepte" ? " is-active" : "") + '" href="#/" data-link' + (tab === "rezepte" ? ' aria-current="page"' : "") + ">" +
          iconBook() + "<span>Rezepte</span></a>" +
        '<a class="tab' + (tab === "einkauf" ? " is-active" : "") + '" href="#/einkauf" data-link' + (tab === "einkauf" ? ' aria-current="page"' : "") + ">" +
          iconCart() + "<span>Einkauf</span></a>" +
      "</nav>"
    );
  }

  function backupLink() {
    return '<a class="btn btn-quiet" href="#/backup" data-link>Backup</a>';
  }

  function showToast(message) {
    toastEl.hidden = false;
    toastEl.textContent = message;
    toastEl.classList.add("is-on");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove("is-on");
      setTimeout(() => {
        if (!toastEl.classList.contains("is-on")) toastEl.hidden = true;
      }, 200);
    }, 2600);
  }

  function closeDialog() {
    dialogRoot.innerHTML = "";
  }

  function openDialog({ title, text, bodyHtml, actions, wide }) {
    const buttons = actions
      .map((action, i) => {
        const cls = "btn " + (action.className || "btn-ghost");
        return '<button type="button" class="' + cls + '" data-dialog-action="' + i + '">' + escapeHtml(action.label) + "</button>";
      })
      .join("");

    dialogRoot.innerHTML =
      '<div class="dialog-backdrop" role="presentation">' +
        '<div class="dialog-card' + (wide ? " dialog-wide" : "") + '" role="dialog" aria-modal="true" aria-labelledby="dialog-title">' +
          (title ? '<h2 id="dialog-title">' + escapeHtml(title) + "</h2>" : "") +
          (text ? "<p>" + escapeHtml(text) + "</p>" : "") +
          (bodyHtml || "") +
          '<div class="dialog-actions">' + buttons + "</div>" +
        "</div>" +
      "</div>";

    const backdrop = dialogRoot.querySelector(".dialog-backdrop");
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeDialog();
    });
    dialogRoot.querySelectorAll("[data-dialog-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const action = actions[Number(btn.getAttribute("data-dialog-action"))];
        closeDialog();
        if (action && typeof action.onClick === "function") action.onClick();
      });
    });
    const first = dialogRoot.querySelector("button");
    if (first) first.focus();
  }

  /* ---------- Ansicht: Rezeptliste ---------- */

  function renderList() {
    const recipes = getRecipes();
    let body;
    if (recipes.length === 0) {
      body =
        '<div class="empty" id="empty-state">' +
          '<div class="empty-emoji" aria-hidden="true">🍲</div>' +
          "<h2>Noch keine Rezepte</h2>" +
          "<p>Leg dein erstes Rezept an — Titel, Zutaten und Zubereitung, fertig.</p>" +
          '<a class="btn btn-primary" href="#/neu" data-link>Neues Rezept</a>' +
          '<a class="btn btn-ghost" href="#/einfuegen" data-link>Rezept einfügen</a>' +
        "</div>";
    } else {
      body =
        '<ul class="recipe-list">' +
        recipes
          .map((recipe) => {
            const count = linesOf(recipe.ingredients).length;
            return (
              "<li>" +
                '<a class="recipe-card" href="#/rezept/' + encodeURIComponent(recipe.id) + '" data-link>' +
                  "<h2>" + escapeHtml(recipe.title) + "</h2>" +
                  '<p class="recipe-meta">' + escapeHtml(personsLabel(recipe.servings) + " · " + pluralZutaten(count)) + "</p>" +
                "</a>" +
              "</li>"
            );
          })
          .join("") +
        "</ul>";
    }

    appEl.innerHTML =
      renderTopbar({ right: backupLink(), nav: true }) +
      '<main class="main has-tabbar">' +
        '<div class="wrap">' +
          '<div class="page-head">' +
            "<div>" +
              "<h1>Alle Rezepte</h1>" +
              (recipes.length
                ? '<p class="lede">' + recipes.length + (recipes.length === 1 ? " Rezept" : " Rezepte") + "</p>"
                : "") +
            "</div>" +
            (recipes.length
              ? '<div class="head-actions">' +
                  '<a class="btn btn-primary btn-block" href="#/neu" data-link>Neues Rezept</a>' +
                  '<a class="btn btn-ghost btn-block" href="#/einfuegen" data-link>Rezept einfügen</a>' +
                "</div>"
              : "") +
          "</div>" +
          body +
        "</div>" +
      "</main>" +
      renderTabbar();
  }

  /* ---------- Ansicht: Rezeptdetail ---------- */

  function ingredientListHtml(recipe, persons) {
    const lines = linesOf(recipe.ingredients);
    if (!lines.length) return '<p class="muted">Keine Zutaten angegeben.</p>';
    const factor = persons / recipe.servings;
    return (
      '<ul class="ingredient-list" id="ingredient-list">' +
      lines.map((line) => "<li>" + escapeHtml(Lib.scaleLine(line, factor)) + "</li>").join("") +
      "</ul>"
    );
  }

  function servingsBoxHtml(recipe, persons) {
    const changed = persons !== recipe.servings;
    return (
      '<div class="servings" id="servings-box">' +
        '<span class="servings-label">Für</span>' +
        '<button type="button" class="step-btn" data-action="servings-minus" aria-label="Eine Person weniger"' + (persons <= 1 ? " disabled" : "") + ">−</button>" +
        '<output class="servings-value" id="servings-value" aria-live="polite">' + persons + "</output>" +
        '<button type="button" class="step-btn" data-action="servings-plus" aria-label="Eine Person mehr"' + (persons >= 99 ? " disabled" : "") + ">+</button>" +
        '<span class="servings-label">' + (persons === 1 ? "Person" : "Personen") + "</span>" +
      "</div>" +
      '<p class="hint servings-hint" id="servings-hint">' +
        (changed
          ? "Das Rezept ist für " + escapeHtml(personsLabel(recipe.servings)) + ' gedacht. <button type="button" class="btn-link" data-action="servings-reset">Zurücksetzen</button>'
          : "Mit + und − rechnest du die Mengen um.") +
      "</p>"
    );
  }

  function notesHtml(recipe) {
    const notes = recipe.notes.slice().sort((a, b) => (a.date < b.date ? 1 : -1));
    const list = notes.length
      ? '<ul class="note-list" id="note-list">' +
        notes
          .map(
            (n) =>
              '<li class="note">' +
                '<div class="note-head"><time datetime="' + escapeHtml(n.date) + '">' + escapeHtml(formatNoteDate(n.date)) + "</time>" +
                '<button type="button" class="btn-link btn-link-danger" data-action="note-delete" data-note-id="' + escapeHtml(n.id) + '">Löschen</button></div>' +
                '<p class="note-text">' + escapeHtml(n.text) + "</p>" +
              "</li>"
          )
          .join("") +
        "</ul>"
      : '<p class="muted" id="note-empty">Noch keine Notizen. Schreib auf, was du beim nächsten Mal ändern willst.</p>';
    return (
      '<form class="note-form" id="note-form">' +
        '<label class="sr-only" for="note-text">Neue Notiz</label>' +
        '<textarea id="note-text" rows="3" placeholder="z. B. Nächstes Mal weniger Salz"></textarea>' +
        '<button type="submit" class="btn btn-ghost" id="note-add">Notiz hinzufügen</button>' +
      "</form>" +
      list
    );
  }

  function photosHtml(photos) {
    const grid = photos.length
      ? '<div class="photo-grid" id="photo-grid">' +
        photos
          .map(
            (p) =>
              '<button type="button" class="photo-thumb" data-action="photo-open" data-photo-id="' + escapeHtml(p.id) + '" aria-label="Foto ansehen">' +
                '<img src="' + escapeHtml(p.dataUrl) + '" alt="Foto zum Rezept" loading="lazy">' +
              "</button>"
          )
          .join("") +
        "</div>"
      : '<p class="muted" id="photo-empty">Noch keine Fotos.</p>';
    return (
      grid +
      '<button type="button" class="btn btn-ghost" id="photo-add" data-action="photo-add">Foto hinzufügen</button>' +
      '<input class="file-input" id="photo-input" type="file" accept="image/*" multiple>'
    );
  }

  function renderDetail(id) {
    const recipe = getRecipe(id);
    if (!recipe) {
      appEl.innerHTML =
        renderTopbar({ back: "#/" }) +
        '<main class="main"><div class="wrap">' +
          "<h1>Rezept nicht gefunden</h1>" +
          '<p class="lede">Dieses Rezept gibt es hier nicht mehr. Vielleicht wurde es gelöscht.</p>' +
          '<p><a class="btn btn-primary" href="#/" data-link>Zur Übersicht</a></p>' +
        "</div></main>";
      return;
    }

    if (viewServings.id !== recipe.id) viewServings = { id: recipe.id, value: recipe.servings };
    const persons = viewServings.value;
    const steps = linesOf(recipe.instructions);
    const stepBlock = steps.length
      ? '<ol class="step-list">' + steps.map((item) => "<li><span>" + escapeHtml(item) + "</span></li>").join("") + "</ol>"
      : '<p class="muted">Keine Zubereitung angegeben.</p>';

    appEl.innerHTML =
      renderTopbar({ back: "#/", nav: true }) +
      '<main class="main has-tabbar"><div class="wrap" id="recipe-detail" data-recipe-id="' + escapeHtml(recipe.id) + '">' +
        '<h1 class="recipe-title">' + escapeHtml(recipe.title) + "</h1>" +
        (recipe.sourceUrl
          ? '<p class="source-line"><a class="source-link" id="source-link" href="' +
            escapeHtml(recipe.sourceUrl) +
            '" target="_blank" rel="noopener noreferrer">Original ansehen</a></p>'
          : "") +
        '<div class="detail-actions">' +
          '<a class="btn btn-primary" href="#/bearbeiten/' + encodeURIComponent(recipe.id) + '" data-link>Bearbeiten</a>' +
          '<button type="button" class="btn btn-danger" data-delete="' + escapeHtml(recipe.id) + '">Löschen</button>' +
        "</div>" +
        '<section class="section"><h2>Zutaten</h2>' +
          '<div id="servings-wrap">' + servingsBoxHtml(recipe, persons) + "</div>" +
          '<div id="ingredients-wrap">' + ingredientListHtml(recipe, persons) + "</div>" +
        "</section>" +
        '<section class="section"><h2>Zubereitung</h2>' + stepBlock + "</section>" +
        '<section class="section"><h2>Notizen</h2><div id="notes-wrap">' + notesHtml(recipe) + "</div></section>" +
        '<section class="section"><h2>Fotos</h2><div id="photos-wrap" class="photos-wrap"><p class="muted">Fotos werden geladen …</p></div></section>' +
      "</div></main>" +
      renderTabbar();

    refreshPhotos(recipe.id, renderToken);
  }

  async function refreshPhotos(recipeId, token) {
    const wrap = document.getElementById("photos-wrap");
    if (!wrap) return;
    const recipe = getRecipe(recipeId);
    if (!recipe) return;
    let photos = [];
    let failed = false;
    try {
      photos = await photosOf(recipe);
    } catch (err) {
      failed = true;
      console.warn("Fotos konnten nicht geladen werden:", err);
    }
    if (token != null && token !== renderToken) return;
    const target = document.getElementById("photos-wrap");
    if (!target) return;
    target.innerHTML = photosHtml(photos) + (failed ? '<p class="muted">Die Fotos konnten gerade nicht geladen werden.</p>' : "");
  }

  function updateServingsView() {
    const recipe = getRecipe(viewServings.id);
    if (!recipe) return;
    const wrap = document.getElementById("servings-wrap");
    const ing = document.getElementById("ingredients-wrap");
    if (wrap) wrap.innerHTML = servingsBoxHtml(recipe, viewServings.value);
    if (ing) ing.innerHTML = ingredientListHtml(recipe, viewServings.value);
  }

  function currentDetailId() {
    const el = document.getElementById("recipe-detail");
    return el ? el.getAttribute("data-recipe-id") : null;
  }

  function addNote(form) {
    const id = currentDetailId();
    const input = document.getElementById("note-text");
    const text = String(input.value || "").trim();
    if (!id || !text) {
      input.focus();
      return;
    }
    const recipe = updateRecipe(id, (r) => {
      r.notes.push({ id: newId(), date: nowIso(), text });
    });
    if (!recipe) return;
    document.getElementById("notes-wrap").innerHTML = notesHtml(recipe);
    showToast("Notiz gespeichert.");
  }

  function confirmDeleteNote(noteId) {
    const id = currentDetailId();
    if (!id) return;
    openDialog({
      title: "Notiz löschen?",
      text: "Die Notiz wird unwiderruflich gelöscht.",
      actions: [
        { label: "Abbrechen", className: "btn-ghost" },
        {
          label: "Ja, löschen",
          className: "btn-danger",
          onClick: () => {
            const recipe = updateRecipe(id, (r) => {
              r.notes = r.notes.filter((n) => n.id !== noteId);
            });
            if (recipe) {
              document.getElementById("notes-wrap").innerHTML = notesHtml(recipe);
              showToast("Notiz gelöscht.");
            }
          }
        }
      ]
    });
  }

  async function addPhotos(files) {
    const id = currentDetailId();
    if (!id || !files.length) return;
    let added = 0;
    let failed = 0;
    for (const file of files) {
      try {
        const dataUrl = await compressImage(file);
        const photo = { id: newId(), recipeId: id, dataUrl, createdAt: nowIso() };
        await photoPut(photo);
        const ok = updateRecipe(id, (r) => {
          r.photos.push(photo.id);
        });
        if (!ok) {
          await photoDelete(photo.id).catch(() => {});
          failed += 1;
        } else {
          added += 1;
        }
      } catch (err) {
        console.warn("Foto konnte nicht gespeichert werden:", err);
        failed += 1;
      }
    }
    if (currentDetailId() === id) await refreshPhotos(id, null);
    if (failed && !added) showToast("Das Foto konnte nicht gespeichert werden.");
    else if (failed) showToast(added + " Foto(s) gespeichert, " + failed + " nicht.");
    else showToast(added === 1 ? "Foto gespeichert." : added + " Fotos gespeichert.");
  }

  async function openPhotoViewer(photoId) {
    let photo = null;
    try {
      photo = await photoGet(photoId);
    } catch (err) {
      photo = null;
    }
    if (!photo) {
      showToast("Dieses Foto wurde nicht gefunden.");
      return;
    }
    openDialog({
      wide: true,
      bodyHtml: '<img class="photo-large" id="photo-large" src="' + escapeHtml(photo.dataUrl) + '" alt="Foto zum Rezept">',
      actions: [
        { label: "Schliessen", className: "btn-primary" },
        { label: "Foto löschen", className: "btn-danger", onClick: () => confirmDeletePhoto(photoId) }
      ]
    });
  }

  function confirmDeletePhoto(photoId) {
    const id = currentDetailId();
    if (!id) return;
    openDialog({
      title: "Foto löschen?",
      text: "Das Foto wird unwiderruflich gelöscht.",
      actions: [
        { label: "Abbrechen", className: "btn-ghost" },
        {
          label: "Ja, löschen",
          className: "btn-danger",
          onClick: async () => {
            try {
              await photoDelete(photoId);
            } catch (err) {
              console.warn(err);
            }
            updateRecipe(id, (r) => {
              r.photos = r.photos.filter((p) => p !== photoId);
            });
            await refreshPhotos(id, null);
            showToast("Foto gelöscht.");
          }
        }
      ]
    });
  }

  /* ---------- Ansicht: Formular ---------- */

  function renderForm(id) {
    const existing = id ? getRecipe(id) : null;
    if (id && !existing) {
      go("#/");
      showToast("Dieses Rezept gibt es nicht mehr.");
      return;
    }
    const isEdit = Boolean(existing);
    const draft = !existing && formDraft ? formDraft : null;
    const cancelTo = existing ? "#/rezept/" + encodeURIComponent(existing.id) : draft ? "#/einfuegen" : "#/";

    appEl.innerHTML =
      renderTopbar({ back: cancelTo }) +
      '<main class="main"><div class="wrap">' +
        '<div class="page-head"><h1>' + (isEdit ? "Rezept bearbeiten" : "Neues Rezept") + "</h1></div>" +
        (draft && draft.hint ? '<div class="parse-hint" id="parse-hint">' + escapeHtml(draft.hint) + "</div>" : "") +
        '<form class="form" id="recipe-form" novalidate>' +
          (existing ? '<input type="hidden" name="recipe-id" value="' + escapeHtml(existing.id) + '">' : "") +
          '<div class="field">' +
            '<label for="field-title">Titel</label>' +
            '<input id="field-title" name="title" type="text" required maxlength="200" autocomplete="off" placeholder="z. B. Rösti mit Ei">' +
            '<div class="field-error" id="title-error"></div>' +
          "</div>" +
          '<div class="field field-short">' +
            '<label for="field-servings">Für wie viele Personen?</label>' +
            '<input id="field-servings" name="servings" type="number" inputmode="numeric" min="1" max="99" step="1" value="' + DEFAULT_SERVINGS + '">' +
            '<p class="hint">Die Mengen in den Zutaten gelten für diese Anzahl.</p>' +
          "</div>" +
          '<div class="field">' +
            '<label for="field-source">Link zur Webseite (Quelle)</label>' +
            '<input id="field-source" name="sourceUrl" type="url" inputmode="url" autocomplete="off" placeholder="https://www.beispiel.ch/rezept" maxlength="500">' +
            '<p class="hint">Optional. Wenn das Rezept von einer Webseite stammt, kannst du den Link hier merken.</p>' +
            '<div class="field-error" id="source-error"></div>' +
          "</div>" +
          '<div class="field">' +
            '<label for="field-ingredients">Zutaten</label>' +
            '<p class="hint">Eine Zutat pro Zeile, am besten mit Menge, z. B. «200 g Mehl» oder «2 Eier». Nur dann kann ich umrechnen.</p>' +
            '<textarea id="field-ingredients" name="ingredients" rows="8" placeholder="800 g Kartoffeln&#10;1 Zwiebel&#10;Salz, Pfeffer, Butter"></textarea>' +
          "</div>" +
          '<div class="field">' +
            '<label for="field-instructions">Zubereitung</label>' +
            '<p class="hint">Ein Schritt pro Zeile. Die Nummerierung kommt von allein.</p>' +
            '<textarea id="field-instructions" name="instructions" rows="8" placeholder="Kartoffeln reiben und gut ausdrücken.&#10;In der Pfanne goldbraun braten."></textarea>' +
          "</div>" +
          '<div class="form-actions">' +
            '<button type="submit" class="btn btn-primary btn-block">Speichern</button>' +
            '<button type="button" class="btn btn-ghost btn-block" data-go="' +
              cancelTo +
            '">Abbrechen</button>' +
          "</div>" +
        "</form>" +
      "</div></main>";

    if (existing) {
      document.getElementById("field-title").value = existing.title;
      document.getElementById("field-servings").value = existing.servings;
      document.getElementById("field-source").value = existing.sourceUrl || "";
      document.getElementById("field-ingredients").value = existing.ingredients;
      document.getElementById("field-instructions").value = existing.instructions;
    } else if (draft) {
      document.getElementById("field-title").value = draft.title || "";
      document.getElementById("field-servings").value = draft.servings || DEFAULT_SERVINGS;
      document.getElementById("field-source").value = draft.sourceUrl || "";
      document.getElementById("field-ingredients").value = draft.ingredients || "";
      document.getElementById("field-instructions").value = draft.instructions || "";
    }
    document.getElementById("field-title").focus();
  }

  function onSubmitRecipe(form) {
    const titleInput = document.getElementById("field-title");
    const title = String(titleInput.value || "").trim();
    const errorEl = document.getElementById("title-error");
    if (!title) {
      if (errorEl) errorEl.textContent = "Bitte gib einen Titel ein.";
      titleInput.focus();
      return;
    }
    if (errorEl) errorEl.textContent = "";

    const sourceInput = document.getElementById("field-source");
    const sourceRaw = String(sourceInput.value || "").trim();
    const sourceError = document.getElementById("source-error");
    let sourceUrl = "";
    if (sourceRaw) {
      sourceUrl = cleanSourceUrl(sourceRaw);
      if (!sourceUrl) {
        if (sourceError) sourceError.textContent = "Bitte gib einen gültigen Link ein, zum Beispiel https://www.beispiel.ch/rezept";
        sourceInput.focus();
        return;
      }
    }
    if (sourceError) sourceError.textContent = "";

    const idInput = form.querySelector('input[name="recipe-id"]');
    const existing = idInput && idInput.value ? getRecipe(idInput.value) : null;
    const recipe = {
      id: existing ? existing.id : newId(),
      title,
      servings: cleanServings(document.getElementById("field-servings").value),
      sourceUrl,
      ingredients: String(document.getElementById("field-ingredients").value || "").replace(/\r\n/g, "\n"),
      instructions: String(document.getElementById("field-instructions").value || "").replace(/\r\n/g, "\n"),
      notes: existing ? existing.notes : [],
      photos: existing ? existing.photos : [],
      createdAt: existing ? existing.createdAt : nowIso(),
      updatedAt: nowIso()
    };
    if (!upsertRecipe(recipe)) return;
    formDraft = null;
    viewServings = { id: null, value: DEFAULT_SERVINGS };
    showToast("Rezept gespeichert.");
    go("#/rezept/" + encodeURIComponent(recipe.id));
  }

  function confirmDelete(id) {
    const recipe = getRecipe(id);
    if (!recipe) return;
    openDialog({
      title: "Rezept löschen?",
      text: "«" + recipe.title + "» wird mit allen Notizen und Fotos unwiderruflich gelöscht.",
      actions: [
        { label: "Abbrechen", className: "btn-ghost" },
        {
          label: "Ja, löschen",
          className: "btn-danger",
          onClick: async () => {
            for (const photoId of recipe.photos) {
              try {
                await photoDelete(photoId);
              } catch (err) {
                console.warn(err);
              }
            }
            const store = loadStore();
            store.recipes = store.recipes.filter((r) => r.id !== id);
            delete store.einkauf.selection[id];
            markDeleted(id);
            saveStore(store);
            showToast("Rezept gelöscht.");
            go("#/");
          }
        }
      ]
    });
  }

  /* ---------- Ansicht: Einkauf ---------- */

  function shoppingState() {
    const store = loadStore();
    const recipes = store.recipes.slice().sort((a, b) => a.title.localeCompare(b.title, "de-CH"));
    const known = new Set(recipes.map((r) => r.id));
    const selection = {};
    for (const id of Object.keys(store.einkauf.selection)) {
      if (known.has(id)) selection[id] = store.einkauf.selection[id];
    }
    const built = Lib.buildShoppingList(recipes, selection, store.einkauf.overrides);
    const applied = Lib.applyHave(built, store.einkauf.have);
    return {
      recipes,
      selection,
      groups: applied.groups,
      home: applied.home,
      items: applied.items,
      checked: store.einkauf.checked,
      overrides: store.einkauf.overrides,
      have: store.einkauf.have
    };
  }

  function selectionHtml(state) {
    if (!state.recipes.length) {
      return (
        '<div class="empty" id="shop-no-recipes"><div class="empty-emoji" aria-hidden="true">🛒</div>' +
        "<h2>Noch keine Rezepte</h2><p>Sobald du Rezepte angelegt hast, kannst du hier einkaufen planen.</p>" +
        '<a class="btn btn-primary" href="#/neu" data-link>Neues Rezept</a></div>'
      );
    }
    return (
      '<ul class="pick-list" id="pick-list">' +
      state.recipes
        .map((r) => {
          const persons = state.selection[r.id];
          const on = persons != null;
          return (
            '<li class="pick' + (on ? " is-on" : "") + '" data-recipe-id="' + escapeHtml(r.id) + '">' +
              '<button type="button" class="pick-toggle" data-action="pick-toggle" data-id="' + escapeHtml(r.id) + '" role="checkbox" aria-checked="' + on + '">' +
                '<span class="box" aria-hidden="true"></span>' +
                '<span class="pick-title">' + escapeHtml(r.title) + "</span>" +
              "</button>" +
              (on
                ? '<div class="pick-persons">' +
                    '<span class="servings-label">Für</span>' +
                    '<button type="button" class="step-btn" data-action="pick-minus" data-id="' + escapeHtml(r.id) + '" aria-label="Eine Person weniger für ' + escapeHtml(r.title) + '"' + (persons <= 1 ? " disabled" : "") + ">−</button>" +
                    '<output class="servings-value">' + persons + "</output>" +
                    '<button type="button" class="step-btn" data-action="pick-plus" data-id="' + escapeHtml(r.id) + '" aria-label="Eine Person mehr für ' + escapeHtml(r.title) + '"' + (persons >= 99 ? " disabled" : "") + ">+</button>" +
                    '<span class="servings-label">' + (persons === 1 ? "Person" : "Personen") + "</span>" +
                  "</div>"
                : "") +
            "</li>"
          );
        })
        .join("") +
      "</ul>"
    );
  }

  function shopItemHtml(it, state) {
    const isDone = Boolean(state.checked[it.key]);
    return (
      '<li class="shop-item' + (isDone ? " is-done" : "") + (it.reduced ? " is-reduced" : "") + '" data-key="' + escapeHtml(it.key) + '">' +
        '<button type="button" class="shop-check" data-action="shop-toggle" data-key="' + escapeHtml(it.key) + '" role="checkbox" aria-checked="' + isDone + '" aria-label="Abhaken: ' + escapeHtml(it.name) + '">' +
          '<span class="box" aria-hidden="true"></span>' +
        "</button>" +
        '<button type="button" class="shop-open" data-action="shop-have" data-key="' + escapeHtml(it.key) + '" aria-label="Menge ändern: ' + escapeHtml(it.name) + '">' +
          '<span class="shop-text">' +
            (it.text ? '<span class="shop-qty">' + (it.reduced ? "noch " : "") + escapeHtml(it.text) + "</span> " : "") +
            '<span class="shop-name">' + escapeHtml(it.name) + "</span>" +
            (it.reduced ? ' <span class="shop-total">von ' + escapeHtml(it.totalText) + "</span>" : "") +
          "</span>" +
        "</button>" +
        '<button type="button" class="shop-move" data-action="shop-category" data-stem="' + escapeHtml(it.stem) + '" data-name="' + escapeHtml(it.name) + '" aria-label="Abteilung ändern für ' + escapeHtml(it.name) + '" title="Abteilung ändern">' + iconMove() + "</button>" +
      "</li>"
    );
  }

  function shopHomeHtml(state) {
    if (!state.home.length) return "";
    return (
      '<section class="shop-group shop-home" id="shop-home" data-category="Schon zuhause">' +
        "<h3>Schon zuhause</h3>" +
        '<ul class="shop-items">' +
        state.home
          .map(
            (it) =>
              '<li class="shop-item shop-home-item" data-key="' + escapeHtml(it.key) + '">' +
                '<span class="shop-open shop-home-text"><span class="shop-text">' +
                  (it.totalText ? '<span class="shop-qty">' + escapeHtml(it.totalText) + "</span> " : "") +
                  '<span class="shop-name">' + escapeHtml(it.name) + "</span>" +
                  (it.haveText && it.dim !== "none" ? ' <span class="shop-total">du hast ' + escapeHtml(it.haveText) + "</span>" : "") +
                "</span></span>" +
                '<button type="button" class="btn btn-ghost btn-small shop-back" data-action="home-back" data-key="' + escapeHtml(it.key) + '" aria-label="Zurück auf die Liste: ' + escapeHtml(it.name) + '">Zurück auf die Liste</button>' +
              "</li>"
          )
          .join("") +
        "</ul>" +
      "</section>"
    );
  }

  function shoppingListHtml(state) {
    const selectedCount = Object.keys(state.selection).length;
    if (!state.recipes.length) return "";
    const hasAnyState = selectedCount > 0 || Object.keys(state.checked).length > 0 || Object.keys(state.have).length > 0;
    const newListBtn = hasAnyState
      ? '<button type="button" class="btn btn-ghost btn-small" data-action="shop-new">Neue Einkaufsliste</button>'
      : "";
    if (!selectedCount) {
      return (
        (newListBtn ? '<div class="shop-head shop-head-end">' + newListBtn + "</div>" : "") +
        '<p class="muted shop-hint" id="shop-empty">Wähle oben ein oder mehrere Gerichte aus. Dann erscheint hier deine Einkaufsliste.</p>'
      );
    }
    if (!state.items.length) {
      return (
        '<div class="shop-head shop-head-end">' + newListBtn + "</div>" +
        '<p class="muted shop-hint" id="shop-empty">In den gewählten Gerichten stehen keine Zutaten.</p>'
      );
    }
    let total = 0;
    let done = 0;
    for (const g of state.groups) {
      for (const it of g.items) {
        total += 1;
        if (state.checked[it.key]) done += 1;
      }
    }
    const groups = state.groups
      .map(
        (g) =>
          '<section class="shop-group" data-category="' + escapeHtml(g.category) + '">' +
            "<h3>" + escapeHtml(g.category) + "</h3>" +
            '<ul class="shop-items">' +
            g.items.map((it) => shopItemHtml(it, state)).join("") +
            "</ul>" +
          "</section>"
      )
      .join("");
    const homeCount = state.home.length;
    return (
      '<div class="shop-head">' +
        '<p class="lede" id="shop-count">' + total + " Artikel" + (done ? " · " + done + " erledigt" : "") + (homeCount ? " · " + homeCount + " schon zuhause" : "") + "</p>" +
        '<div class="shop-head-actions">' +
          (done ? '<button type="button" class="btn btn-ghost btn-small" data-action="shop-reset">Haken entfernen</button>' : "") +
          newListBtn +
        "</div>" +
      "</div>" +
      groups +
      shopHomeHtml(state) +
      '<p class="hint shop-tip">Tipp: Tippe auf eine Zutat, um einzutragen, wie viel du schon zuhause hast. Mit dem Pfeil-Symbol rechts verschiebst du sie in eine andere Abteilung. Das merke ich mir.</p>'
    );
  }

  function renderEinkauf() {
    const state = shoppingState();
    appEl.innerHTML =
      renderTopbar({ right: backupLink(), nav: true, wide: true }) +
      '<main class="main has-tabbar">' +
        '<div class="wrap wrap-wide">' +
          '<div class="page-head"><h1>Einkauf</h1></div>' +
          '<div class="shop-layout">' +
            '<section class="shop-col" aria-labelledby="pick-heading">' +
              '<h2 class="col-title" id="pick-heading">Was kochst du?</h2>' +
              '<div id="shop-select">' + selectionHtml(state) + "</div>" +
            "</section>" +
            '<section class="shop-col" aria-labelledby="list-heading">' +
              '<h2 class="col-title" id="list-heading">Einkaufsliste</h2>' +
              '<div id="shop-list">' + shoppingListHtml(state) + "</div>" +
            "</section>" +
          "</div>" +
        "</div>" +
      "</main>" +
      renderTabbar();
  }

  function refreshEinkauf(selectionToo) {
    const state = shoppingState();
    const sel = document.getElementById("shop-select");
    const list = document.getElementById("shop-list");
    if (selectionToo && sel) sel.innerHTML = selectionHtml(state);
    if (list) list.innerHTML = shoppingListHtml(state);
  }

  function pickToggle(id) {
    const recipe = getRecipe(id);
    if (!recipe) return;
    updateEinkauf((e) => {
      if (e.selection[id] != null) delete e.selection[id];
      else e.selection[id] = recipe.servings;
    });
    refreshEinkauf(true);
  }

  function pickChange(id, delta) {
    updateEinkauf((e) => {
      const cur = Number(e.selection[id]);
      if (!(cur >= 1)) return;
      e.selection[id] = Math.min(99, Math.max(1, cur + delta));
    });
    refreshEinkauf(true);
  }

  function shopToggle(key) {
    updateEinkauf((e) => {
      if (e.checked[key]) delete e.checked[key];
      else e.checked[key] = true;
    });
    refreshEinkauf(false);
  }

  function chooseCategory(stem, name) {
    const store = loadStore();
    const overridden = store.einkauf.overrides[stem];
    const actions = Lib.CATEGORIES.map((cat) => ({
      label: (overridden === cat ? "✓ " : "") + cat,
      className: overridden === cat ? "btn-primary" : "btn-ghost",
      onClick: () => {
        updateEinkauf((e) => {
          e.overrides[stem] = cat;
        });
        refreshEinkauf(false);
        showToast("«" + name + "» ist jetzt bei " + cat + ".");
      }
    }));
    if (overridden) {
      actions.push({
        label: "Wieder automatisch",
        className: "btn-ghost",
        onClick: () => {
          updateEinkauf((e) => {
            delete e.overrides[stem];
          });
          refreshEinkauf(false);
        }
      });
    }
    actions.push({ label: "Abbrechen", className: "btn-quiet" });
    openDialog({
      title: "In welche Abteilung gehört «" + name + "»?",
      actions,
      wide: true
    });
  }

  /* ---------- Einkauf: «Wie viel hast du schon?» ---------- */

  let haveSheetKey = "";

  function findShopItem(key) {
    return shoppingState().items.find((it) => it.key === key) || null;
  }

  function closeHaveSheet() {
    haveSheetKey = "";
    closeDialog();
  }

  function openHaveSheet(key) {
    const it = findShopItem(key);
    if (!it) return;
    haveSheetKey = key;
    const hasAmount = it.dim !== "none";
    const total = it.totalText;
    let body;
    if (hasAmount) {
      const u = Lib.haveUnits(it);
      const prefill = it.haveQty > 0 ? Lib.haveInUnit(it, it.haveQty, u.selected) : "";
      const unitControl = u.options.length
        ? '<select id="have-unit" class="have-unit" aria-label="Einheit">' +
            u.options.map((o) => '<option value="' + escapeHtml(o) + '"' + (o === u.selected ? " selected" : "") + ">" + escapeHtml(o) + "</option>").join("") +
          "</select>"
        : '<span class="have-unit-text" id="have-unit-text">' + escapeHtml(u.selected) + "</span>";
      body =
        '<p class="hint have-need">Du brauchst insgesamt <strong>' + escapeHtml(total) + " " + escapeHtml(it.rawName) + "</strong>.</p>" +
        '<div class="field">' +
          '<label for="have-amount">Wie viel hast du schon?</label>' +
          '<div class="have-row">' +
            '<input id="have-amount" name="haveAmount" type="text" inputmode="decimal" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="z. B. 100" maxlength="12" value="' + escapeHtml(prefill) + '">' +
            unitControl +
          "</div>" +
          '<div class="field-error" id="have-error" role="alert"></div>' +
        "</div>";
    } else {
      body = '<p class="hint have-need">Bei dieser Zutat gibt es keine Menge. Hast du sie schon zuhause?</p>';
    }
    dialogRoot.innerHTML =
      '<div class="dialog-backdrop" role="presentation">' +
        '<form class="dialog-card have-sheet" id="have-form" role="dialog" aria-modal="true" aria-labelledby="have-title" novalidate>' +
          '<h2 id="have-title">' + escapeHtml(it.rawName) + "</h2>" +
          body +
          '<div class="dialog-actions">' +
            (hasAmount ? '<button type="submit" class="btn btn-primary" id="have-save">Speichern</button>' : "") +
            '<button type="button" class="btn ' + (hasAmount ? "btn-ghost" : "btn-primary") + '" id="have-all" data-action="have-all">Habe ich alles</button>' +
            (it.haveQty > 0 ? '<button type="button" class="btn btn-ghost" id="have-clear" data-action="have-clear">Zurücksetzen</button>' : "") +
            '<button type="button" class="btn btn-quiet" id="have-cancel" data-action="have-cancel">Abbrechen</button>' +
          "</div>" +
        "</form>" +
      "</div>";
    const backdrop = dialogRoot.querySelector(".dialog-backdrop");
    backdrop.addEventListener("click", (event) => {
      if (event.target === backdrop) closeHaveSheet();
    });
    const input = document.getElementById("have-amount");
    const first = input || document.getElementById("have-all");
    if (first) {
      first.focus();
      if (input && input.value) input.select();
    }
  }

  function setHave(key, base) {
    updateEinkauf((e) => {
      if (base > 0) e.have[key] = base;
      else delete e.have[key];
    });
    refreshEinkauf(false);
  }

  function saveHaveSheet() {
    const it = findShopItem(haveSheetKey);
    if (!it) return closeHaveSheet();
    const errorEl = document.getElementById("have-error");
    const value = Lib.parseAmount(document.getElementById("have-amount").value);
    if (value == null) {
      errorEl.textContent = "Bitte gib eine Zahl ein, zum Beispiel 100 oder 1,5.";
      document.getElementById("have-amount").focus();
      return;
    }
    const unitEl = document.getElementById("have-unit");
    const unitName = unitEl ? unitEl.value : "";
    const base = Lib.haveToBase(it, value, unitName);
    if (!(base < 1e9)) {
      errorEl.textContent = "Diese Zahl ist zu gross.";
      return;
    }
    const name = it.rawName;
    closeHaveSheet();
    setHave(it.key, base);
    const after = findShopItem(it.key);
    if (!(base > 0)) showToast("«" + name + "»: nichts mehr gemerkt.");
    else if (after && after.atHome) showToast("«" + name + "» ist schon zuhause.");
    else if (after) showToast("Gemerkt: noch " + after.text + " " + after.name + ".");
  }

  function haveAll() {
    const it = findShopItem(haveSheetKey);
    if (!it) return closeHaveSheet();
    const name = it.rawName;
    const base = it.dim === "none" ? 1 : Math.max(it.haveQty, Lib.needShown(it));
    closeHaveSheet();
    setHave(it.key, base);
    showToast("«" + name + "» ist schon zuhause.");
  }

  function haveClear() {
    const it = findShopItem(haveSheetKey);
    closeHaveSheet();
    if (!it) return;
    setHave(it.key, 0);
    showToast("«" + it.rawName + "»: wieder auf der Liste.");
  }

  function homeBack(key) {
    const it = findShopItem(key);
    setHave(key, 0);
    if (it) showToast("«" + it.rawName + "» ist wieder auf der Liste.");
  }

  function confirmNewList() {
    openDialog({
      title: "Neue Einkaufsliste starten?",
      text: "Die gewählten Gerichte, die Personenzahlen, alle Haken und alles, was du schon zuhause hast, werden geleert. Deine Rezepte bleiben unverändert.",
      actions: [
        { label: "Abbrechen", className: "btn-ghost" },
        {
          label: "Ja, neue Liste",
          className: "btn-primary",
          onClick: () => {
            updateEinkauf((e) => {
              e.selection = {};
              e.checked = {};
              e.have = {};
            });
            refreshEinkauf(true);
            showToast("Neue Einkaufsliste ist bereit.");
          }
        }
      ]
    });
  }

  /* ---------- Ansicht: Backup ---------- */

  function renderPaste() {
    const previousUrl = formDraft && formDraft.sourceUrl ? formDraft.sourceUrl : "";
    const previousText = formDraft && formDraft.raw ? formDraft.raw : "";
    appEl.innerHTML =
      renderTopbar({ back: "#/", nav: true }) +
      '<main class="main has-tabbar"><div class="wrap">' +
        '<div class="page-head"><h1>Rezept einfügen</h1></div>' +
        '<p class="lede" style="margin-bottom:20px">Kopiere den Rezepttext von einer Webseite und füge ihn hier ein. Ich teile ihn in Titel, Personen, Zutaten und Zubereitung auf. Du kannst alles noch prüfen und anpassen, bevor etwas gespeichert wird. Selbst getippte Rezepte legst du weiterhin über «Neues Rezept» an.</p>' +
        '<form class="form" id="paste-form" novalidate>' +
          '<div class="field">' +
            '<label for="paste-text">Text vom Rezept</label>' +
            '<textarea id="paste-text" name="paste" rows="14" placeholder="Hier den kopierten Rezepttext einfügen …"></textarea>' +
            '<div class="field-error" id="paste-error"></div>' +
          "</div>" +
          '<div class="field">' +
            '<label for="paste-source">Link zur Webseite (optional)</label>' +
            '<input id="paste-source" name="pasteSource" type="url" inputmode="url" autocomplete="off" placeholder="https://www.beispiel.ch/rezept" maxlength="500">' +
          "</div>" +
          '<div class="form-actions">' +
            '<button type="submit" class="btn btn-primary btn-block" id="paste-submit">Weiter zum Bearbeiten</button>' +
            '<button type="button" class="btn btn-ghost btn-block" data-go="#/">Abbrechen</button>' +
          "</div>" +
        "</form>" +
      "</div></main>" +
      renderTabbar();
    document.getElementById("paste-text").value = previousText;
    document.getElementById("paste-source").value = previousUrl;
    document.getElementById("paste-text").focus();
  }

  function onSubmitPaste(form) {
    const textInput = document.getElementById("paste-text");
    const errorEl = document.getElementById("paste-error");
    const raw = String(textInput.value || "").trim();
    if (!raw) {
      if (errorEl) errorEl.textContent = "Bitte füge zuerst den Rezepttext ein.";
      textInput.focus();
      return;
    }
    if (errorEl) errorEl.textContent = "";
    const sourceRaw = String(document.getElementById("paste-source").value || "").trim();
    const parsed = Lib.parseRecipeText(raw);
    const hint = parsed.weak
      ? "Ich konnte nur wenig erkennen. Bitte ergänze Titel, Zutaten und Zubereitung, bevor du speicherst."
      : "Ich habe den Text so gut wie möglich aufgeteilt. Bitte prüfe die Felder und passe sie an, bevor du speicherst.";
    formDraft = {
      title: parsed.title,
      servings: parsed.servings,
      ingredients: parsed.ingredients,
      instructions: parsed.instructions,
      sourceUrl: sourceRaw,
      raw,
      hint
    };
    go("#/neu");
  }

  function renderBackup() {
    const cfgBefore = loadSyncCfg();
    appEl.innerHTML =
      renderTopbar({ back: "#/", nav: true }) +
      '<main class="main has-tabbar"><div class="wrap">' +
        '<div class="page-head"><h1>Backup &amp; Sync</h1></div>' +
        '<p class="lede" style="margin-bottom:20px">Deine Rezepte, Notizen und Fotos bleiben in diesem Browser gespeichert. Damit nichts verloren geht, sichere sie ab und zu als Datei.</p>' +
        '<section class="backup-card">' +
          "<h2>Exportieren</h2>" +
          "<p>Speichert alle Rezepte mit Notizen und Fotos (und deine Einkaufs-Einstellungen) als eine Datei auf deinem Gerät. Mit vielen Fotos kann die Datei etwas gross werden.</p>" +
          '<button type="button" class="btn btn-primary" id="btn-export">Rezepte exportieren</button>' +
        "</section>" +
        '<section class="backup-card">' +
          "<h2>Importieren</h2>" +
          "<p>Lädt Rezepte aus einer zuvor exportierten Datei. Du kannst sie zu den bisherigen hinzufügen oder alle ersetzen. Auch Dateien aus der ersten Version der App funktionieren.</p>" +
          '<button type="button" class="btn btn-ghost" id="btn-import">Rezepte importieren</button>' +
          '<input class="file-input" id="import-file" type="file" accept="application/json,.json">' +
        "</section>" +
        renderSyncCard() +
      "</div></main>" +
      renderTabbar();
    if (cfgBefore) {
      const u = document.getElementById("sync-url");
      if (u) u.value = cfgBefore.url;
    }
  }

  async function exportRecipes() {
    try {
      const store = loadStore();
      const recipes = [];
      for (const r of store.recipes) {
        const photos = (await photosOf(r)).map((p) => ({ id: p.id, dataUrl: p.dataUrl, createdAt: p.createdAt }));
        recipes.push(Object.assign({}, r, { photos }));
      }
      const payload = {
        version: STORAGE_VERSION,
        exportedAt: nowIso(),
        recipes,
        einkauf: store.einkauf
      };
      const blob = new Blob([JSON.stringify(payload)], { type: "application/json" });
      const filename = "rezepte-" + formatLocalDate(new Date()) + ".json";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast("Backup gespeichert.");
    } catch (err) {
      console.warn("Export fehlgeschlagen:", err);
      openDialog({
        title: "Export nicht möglich",
        text: "Das Backup konnte nicht erstellt werden. Bitte versuche es noch einmal.",
        actions: [{ label: "Schliessen", className: "btn-primary" }]
      });
    }
  }

  function parseBackupPayload(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      throw new Error("invalid-json");
    }
    let list;
    let einkauf = null;
    if (data && typeof data === "object" && Array.isArray(data.recipes)) {
      if (Number(data.version) > STORAGE_VERSION) throw new Error("too-new");
      list = data.recipes;
      einkauf = data.einkauf && typeof data.einkauf === "object" ? cleanEinkauf(data.einkauf) : null;
    } else if (Array.isArray(data)) {
      list = data;
    } else {
      throw new Error("invalid-shape");
    }

    const cleaned = [];
    for (const entry of list) {
      if (!entry || typeof entry !== "object") continue;
      const title = String(entry.title || "").trim();
      if (!title) continue;
      const recipe = {
        id: typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : newId(),
        title,
        ingredients: entry.ingredients != null ? String(entry.ingredients) : "",
        instructions:
          entry.instructions != null ? String(entry.instructions) : entry.zubereitung != null ? String(entry.zubereitung) : "",
        // nur gesetzt, wenn die Datei das Feld wirklich enthält (alte Backups haben es nicht)
        servings: entry.servings != null ? cleanServings(entry.servings) : undefined,
        notes: Array.isArray(entry.notes) ? cleanNotes(entry.notes) : undefined,
        sourceUrl: entry.sourceUrl != null ? cleanSourceUrl(entry.sourceUrl) : undefined,
        photoData: undefined,
        createdAt: typeof entry.createdAt === "string" ? entry.createdAt : nowIso(),
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : nowIso()
      };
      if (Array.isArray(entry.photos)) {
        recipe.photoData = [];
        for (const p of entry.photos) {
          if (p && typeof p === "object" && typeof p.dataUrl === "string" && /^data:image\//.test(p.dataUrl)) {
            recipe.photoData.push({
              id: typeof p.id === "string" && p.id ? p.id : newId(),
              dataUrl: p.dataUrl,
              createdAt: typeof p.createdAt === "string" ? p.createdAt : nowIso()
            });
          }
        }
      }
      cleaned.push(recipe);
    }
    if (list.length > 0 && cleaned.length === 0) throw new Error("no-valid-recipes");
    return { recipes: cleaned, einkauf };
  }

  async function savePhotosOf(recipe) {
    for (const p of recipe.photoData || []) {
      await photoPut({ id: p.id, recipeId: recipe.id, dataUrl: p.dataUrl, createdAt: p.createdAt });
    }
  }

  async function applyImport(parsed, mode) {
    const incoming = parsed.recipes;
    try {
      if (mode === "replace") {
        await photoClear();
        const store = {
          version: STORAGE_VERSION,
          recipes: [],
          einkauf: parsed.einkauf || cleanEinkauf(null)
        };
        for (const inc of incoming) {
          await savePhotosOf(inc);
          store.recipes.push(
            normalizeRecipe(Object.assign({}, inc, { photos: (inc.photoData || []).map((p) => p.id) }))
          );
        }
        if (!saveStore(store)) return;
        showToast(
          incoming.length === 1
            ? "1 Rezept wurde importiert. Die bisherigen wurden ersetzt."
            : incoming.length + " Rezepte wurden importiert. Die bisherigen wurden ersetzt."
        );
      } else {
        const store = loadStore();
        const byId = new Map(store.recipes.map((r) => [r.id, r]));
        let added = 0;
        let updated = 0;
        for (const inc of incoming) {
          const old = byId.get(inc.id);
          let photoIds;
          if (inc.photoData) {
            if (old) for (const pid of old.photos) await photoDelete(pid).catch(() => {});
            await savePhotosOf(inc);
            photoIds = inc.photoData.map((p) => p.id);
          } else {
            photoIds = old ? old.photos : [];
          }
          const merged = normalizeRecipe({
            id: inc.id,
            title: inc.title,
            ingredients: inc.ingredients,
            instructions: inc.instructions,
            servings: inc.servings != null ? inc.servings : old ? old.servings : DEFAULT_SERVINGS,
            notes: inc.notes != null ? inc.notes : old ? old.notes : [],
            sourceUrl: inc.sourceUrl != null && inc.sourceUrl !== "" ? inc.sourceUrl : old ? old.sourceUrl : "",
            photos: photoIds,
            createdAt: old ? old.createdAt : inc.createdAt,
            updatedAt: inc.updatedAt
          });
          if (old) updated += 1;
          else added += 1;
          byId.set(merged.id, merged);
        }
        store.recipes = Array.from(byId.values());
        if (parsed.einkauf) {
          Object.assign(store.einkauf.selection, parsed.einkauf.selection);
          Object.assign(store.einkauf.checked, parsed.einkauf.checked);
          Object.assign(store.einkauf.overrides, parsed.einkauf.overrides);
          Object.assign(store.einkauf.have, parsed.einkauf.have);
        }
        if (!saveStore(store)) return;
        const parts = [];
        if (added) parts.push(added === 1 ? "1 neu" : added + " neu");
        if (updated) parts.push(updated === 1 ? "1 aktualisiert" : updated + " aktualisiert");
        showToast(parts.length ? "Import abgeschlossen: " + parts.join(", ") + "." : "Keine Änderungen.");
      }
    } catch (err) {
      console.warn("Import fehlgeschlagen:", err);
      openDialog({
        title: "Import nicht vollständig",
        text: "Beim Speichern ist etwas schiefgegangen, vielleicht ist der Speicherplatz knapp. Bitte prüfe deine Rezepte.",
        actions: [{ label: "Schliessen", className: "btn-primary" }]
      });
    }
    viewServings = { id: null, value: DEFAULT_SERVINGS };
    go("#/");
    render();
  }

  function askImportMode(parsed) {
    const n = parsed.recipes.length;
    if (n === 0) {
      openDialog({
        title: "Keine Rezepte in der Datei",
        text: "Die Datei enthält keine Rezepte. Es wird nichts geändert.",
        actions: [{ label: "Schliessen", className: "btn-primary" }]
      });
      return;
    }
    const countLabel = n === 1 ? "Die Datei enthält 1 Rezept." : "Die Datei enthält " + n + " Rezepte.";
    openDialog({
      title: "Rezepte importieren",
      text:
        countLabel +
        " Wie sollen sie übernommen werden? «Hinzufügen» ergänzt deine bisherigen Rezepte (gleiche Rezepte werden aktualisiert). «Ersetzen» behält nur die Rezepte aus der Datei.",
      actions: [
        { label: "Zu den bisherigen hinzufügen", className: "btn-primary", onClick: () => applyImport(parsed, "merge") },
        { label: "Alle bisherigen ersetzen", className: "btn-danger", onClick: () => applyImport(parsed, "replace") },
        { label: "Abbrechen", className: "btn-ghost" }
      ]
    });
  }

  async function onImportFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      askImportMode(parseBackupPayload(text));
    } catch (err) {
      let message = "Die Datei ist kein gültiges Backup. Bitte wähle eine JSON-Datei, die von dieser App exportiert wurde.";
      if (err && err.message === "no-valid-recipes") {
        message = "In der Datei wurden keine gültigen Rezepte gefunden. Ein Rezept braucht mindestens einen Titel.";
      } else if (err && err.message === "too-new") {
        message = "Diese Datei stammt aus einer neueren Version der App und kann hier nicht gelesen werden.";
      }
      openDialog({
        title: "Import nicht möglich",
        text: message,
        actions: [{ label: "Schliessen", className: "btn-primary" }]
      });
    }
  }

  /* ---------- Rendern ---------- */

  function render() {
    renderToken += 1;
    closeDialog();
    const route = parseRoute();
    if (route.name === "list") renderList();
    else if (route.name === "detail") renderDetail(route.id);
    else if (route.name === "form") renderForm(route.id);
    else if (route.name === "paste") renderPaste();
    else if (route.name === "backup") renderBackup();
    else if (route.name === "einkauf") renderEinkauf();
    else renderList();
    window.scrollTo(0, 0);
  }

  /* ---------- Ereignisse ---------- */

  document.addEventListener("click", (event) => {
    const neuLink = event.target.closest('a[href="#/neu"]');
    if (neuLink) formDraft = null;

    const goBtn = event.target.closest("[data-go]");
    if (goBtn) {
      event.preventDefault();
      go(goBtn.getAttribute("data-go"));
      return;
    }

    const del = event.target.closest("[data-delete]");
    if (del) {
      event.preventDefault();
      confirmDelete(del.getAttribute("data-delete"));
      return;
    }

    const actionEl = event.target.closest("[data-action]");
    if (actionEl && !actionEl.disabled) {
      const action = actionEl.getAttribute("data-action");
      const dataId = actionEl.getAttribute("data-id");
      switch (action) {
        case "servings-minus":
          viewServings.value = Math.max(1, viewServings.value - 1);
          updateServingsView();
          return;
        case "servings-plus":
          viewServings.value = Math.min(99, viewServings.value + 1);
          updateServingsView();
          return;
        case "servings-reset": {
          const r = getRecipe(viewServings.id);
          if (r) viewServings.value = r.servings;
          updateServingsView();
          return;
        }
        case "note-delete":
          confirmDeleteNote(actionEl.getAttribute("data-note-id"));
          return;
        case "photo-add": {
          const input = document.getElementById("photo-input");
          if (input) {
            input.value = "";
            input.click();
          }
          return;
        }
        case "photo-open":
          openPhotoViewer(actionEl.getAttribute("data-photo-id"));
          return;
        case "pick-toggle":
          pickToggle(dataId);
          return;
        case "pick-minus":
          pickChange(dataId, -1);
          return;
        case "pick-plus":
          pickChange(dataId, 1);
          return;
        case "shop-toggle":
          shopToggle(actionEl.getAttribute("data-key"));
          return;
        case "shop-category":
          chooseCategory(actionEl.getAttribute("data-stem"), actionEl.getAttribute("data-name"));
          return;
        case "shop-have":
          openHaveSheet(actionEl.getAttribute("data-key"));
          return;
        case "have-all":
          haveAll();
          return;
        case "have-clear":
          haveClear();
          return;
        case "have-cancel":
          closeHaveSheet();
          return;
        case "home-back":
          homeBack(actionEl.getAttribute("data-key"));
          return;
        case "shop-new":
          confirmNewList();
          return;
        case "shop-reset":
          updateEinkauf((e) => {
            e.checked = {};
          });
          refreshEinkauf(false);
          return;
        default:
          return;
      }
    }

    if (event.target.id === "btn-sync-now") {
      syncNow({ silent: false });
      return;
    }
    if (event.target.id === "btn-sync-edit") {
      const f = document.getElementById("sync-form");
      const a = document.getElementById("sync-actions");
      if (f) f.hidden = false;
      if (a) a.hidden = true;
      const sec = document.getElementById("sync-secret");
      if (sec) sec.placeholder = "leer lassen = bisheriger Schlüssel";
      const u = document.getElementById("sync-url");
      if (u) u.focus();
      return;
    }
    if (event.target.id === "btn-sync-cancel") {
      render();
      return;
    }
    if (event.target.id === "btn-sync-off") {
      confirmSyncOff();
      return;
    }

    if (event.target.id === "btn-export") {
      exportRecipes();
      return;
    }

    if (event.target.id === "btn-import") {
      const input = document.getElementById("import-file");
      if (input) {
        input.value = "";
        input.click();
      }
    }
  });

  document.addEventListener("change", (event) => {
    if (event.target.id === "import-file") {
      onImportFile(event.target.files && event.target.files[0]);
    } else if (event.target.id === "photo-input") {
      addPhotos(Array.from(event.target.files || []));
    }
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id === "recipe-form") {
      event.preventDefault();
      onSubmitRecipe(event.target);
    } else if (event.target.id === "paste-form") {
      event.preventDefault();
      onSubmitPaste(event.target);
    } else if (event.target.id === "note-form") {
      event.preventDefault();
      addNote(event.target);
    } else if (event.target.id === "sync-form") {
      event.preventDefault();
      onSubmitSync();
    } else if (event.target.id === "have-form") {
      event.preventDefault();
      saveHaveSheet();
    } else if (event.target.id === "sync-setup-form") {
      event.preventDefault();
      onSubmitSetupLink();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dialogRoot.innerHTML) closeDialog();
  });

  // Einmal-Link #sync-setup=<base64 von {url,key}>: ganzer Link, nur der Hash oder nur der Teil danach.
  function parseSyncSetupValue(value) {
    const raw = String(value || "").trim();
    if (!raw) return { error: "Bitte füge den Einrichtungs-Link ein." };
    let text = raw.replace(/\s+/g, "");
    try { text = decodeURIComponent(text); } catch (err) {}
    let payload = text;
    const marked = /#\/?sync-setup=(.*)$/i.exec(text);
    if (marked) payload = marked[1];
    else if (/^sync-setup=/i.test(text)) payload = text.replace(/^sync-setup=/i, "");
    if (!payload) return { error: "Der Einrichtungs-Link ist ungültig oder unvollständig." };
    try {
      let b64 = payload;
      try { b64 = decodeURIComponent(payload); } catch (err) {}
      b64 = b64.replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const data = JSON.parse(atob(b64));
      if (!data || typeof data !== "object") throw new Error("shape");
      const url = cleanServerUrl(data.url);
      const secret = String(data.key != null ? data.key : data.secret || "").trim();
      if (!url) return { error: "Im Einrichtungs-Link fehlt eine gültige Server-Adresse." };
      if (secret.length < 20) return { error: "Im Einrichtungs-Link fehlt der geheime Schlüssel oder er ist unvollständig." };
      return { url, secret };
    } catch (err) {
      return { error: "Der Einrichtungs-Link ist ungültig oder unvollständig." };
    }
  }

  function consumeSyncSetupHash() {
    const raw = location.hash || "";
    if (!/^#\/?sync-setup=/.test(raw)) return null;
    // Zuerst die Adresse bereinigen, damit der Schlüssel nicht in der Verlaufsliste bleibt.
    history.replaceState(null, "", location.pathname + location.search + "#/backup");
    return parseSyncSetupValue(raw);
  }

  async function onSubmitSetupLink() {
    const input = document.getElementById("sync-setup-link");
    const errorEl = document.getElementById("sync-setup-error");
    const btn = document.getElementById("btn-sync-setup");
    const value = input ? input.value : "";
    if (input) input.value = "";
    const setup = parseSyncSetupValue(value);
    const showError = (msg) => {
      if (errorEl) errorEl.textContent = msg;
      showToast(msg);
      if (input) input.focus();
    };
    if (setup.error) return showError(setup.error);
    if (errorEl) errorEl.textContent = "";
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Verbinde …";
    }
    try {
      await applySyncSetup(setup);
    } finally {
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Verbinden";
      }
    }
  }

  async function applySyncSetup(setup) {
    if (!setup) return;
    if (setup.error) {
      const el = document.getElementById("sync-status");
      if (el) {
        el.className = "sync-status is-error";
        el.textContent = setup.error;
      }
      showToast(setup.error);
      return;
    }
    const old = loadSyncCfg();
    const cfg = {
      url: setup.url,
      secret: setup.secret,
      lastSync: "",
      lastError: "",
      deleted: old && old.url === setup.url ? old.deleted : (old ? old.deleted : {})
    };
    const el = document.getElementById("sync-status");
    if (el) {
      el.className = "sync-status is-busy";
      el.textContent = "Verbinde …";
    }
    const btn = document.getElementById("btn-sync-now");
    if (btn) btn.disabled = true;
    try {
      await syncFetch(cfg, "/api/status", { method: "GET" });
    } catch (err) {
      const message = err && err.message ? err.message : "Verbinden hat nicht geklappt.";
      if (el) {
        el.className = "sync-status is-error";
        el.textContent = message;
      }
      if (btn) btn.disabled = false;
      showToast(message);
      return;
    }
    saveSyncCfg(cfg);
    render();
    const res = await syncNow({ silent: true });
    if (res && res.ok && !res.changed) showToast("Verbunden. Alles synchronisiert.");
  }

  function onHashChange() {
    const setup = consumeSyncSetupHash();
    render();
    if (setup) applySyncSetup(setup);
  }

  window.addEventListener("hashchange", onHashChange);

  /* ---------- Start ---------- */

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js", { scope: "./" }).catch((err) => {
        console.warn("Service Worker nicht registriert:", err);
      });
    });
  }

  const initialSetup = consumeSyncSetupHash();
  render();

  // Online-Sync: beim Start (oder über den Einrichtungs-Link), wenn das Gerät wieder online ist und wenn die App wieder sichtbar wird
  if (initialSetup) applySyncSetup(initialSetup);
  else if (loadSyncCfg()) syncNow({ silent: true });
  window.addEventListener("online", () => scheduleSync(500));
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && Date.now() - syncState.lastAttempt > 20000) scheduleSync(300);
  });
})();
