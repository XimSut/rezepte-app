(() => {
  "use strict";

  const STORAGE_KEY = "rezepte-v1";
  const STORAGE_VERSION = 1;

  const appEl = document.getElementById("app");
  const dialogRoot = document.getElementById("dialog-root");
  const toastEl = document.getElementById("toast");

  let toastTimer = 0;

  /* ---------- helpers ---------- */

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function linesOf(text) {
    return String(text || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  }

  function newId() {
    if (crypto.randomUUID) return crypto.randomUUID();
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

  function pluralZutaten(count) {
    if (count === 0) return "Keine Zutaten angegeben";
    if (count === 1) return "1 Zutat";
    return count + " Zutaten";
  }

  /* ---------- storage ---------- */

  function emptyStore() {
    return { version: STORAGE_VERSION, recipes: [] };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyStore();
      const data = JSON.parse(raw);
      if (!data || typeof data !== "object" || !Array.isArray(data.recipes)) {
        return emptyStore();
      }
      return {
        version: STORAGE_VERSION,
        recipes: data.recipes.filter((r) => r && typeof r === "object" && String(r.title || "").trim())
      };
    } catch (err) {
      console.warn("Konnte Rezepte nicht laden:", err);
      return emptyStore();
    }
  }

  function saveStore(store) {
    const payload = {
      version: STORAGE_VERSION,
      recipes: store.recipes
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  }

  function getRecipes() {
    return loadStore().recipes.slice().sort((a, b) => {
      const ta = String(a.title || "").localeCompare(String(b.title || ""), "de-CH");
      return ta;
    });
  }

  function getRecipe(id) {
    return loadStore().recipes.find((r) => r.id === id) || null;
  }

  function upsertRecipe(recipe) {
    const store = loadStore();
    const index = store.recipes.findIndex((r) => r.id === recipe.id);
    if (index === -1) store.recipes.push(recipe);
    else store.recipes[index] = recipe;
    saveStore(store);
  }

  function deleteRecipe(id) {
    const store = loadStore();
    store.recipes = store.recipes.filter((r) => r.id !== id);
    saveStore(store);
  }

  function replaceAllRecipes(recipes) {
    saveStore({ version: STORAGE_VERSION, recipes });
  }

  /* ---------- routing ---------- */

  function parseRoute() {
    const hash = (location.hash || "#/").replace(/^#/, "");
    const parts = hash.split("/").filter(Boolean);
    if (parts.length === 0) return { name: "list" };
    if (parts[0] === "neu") return { name: "form", id: null };
    if (parts[0] === "backup") return { name: "backup" };
    if (parts[0] === "rezept" && parts[1]) return { name: "detail", id: decodeURIComponent(parts[1]) };
    if (parts[0] === "bearbeiten" && parts[1]) return { name: "form", id: decodeURIComponent(parts[1]) };
    return { name: "list" };
  }

  function go(hash) {
    if (location.hash === hash) render();
    else location.hash = hash;
  }

  /* ---------- ui chrome ---------- */

  function iconBack() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M15.5 5.5 8.5 12l7 6.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  }

  function brandMark() {
    return '<img class="brand-mark" src="icons/icon-192.png" width="32" height="32" alt="">';
  }

  function renderTopbar(options) {
    const { back, right } = options || {};
    return (
      '<header class="topbar">' +
        '<div class="wrap topbar-inner">' +
          (back
            ? '<button class="icon-btn" type="button" data-go="' + escapeHtml(back) + '" aria-label="Zurück">' + iconBack() + "</button>"
            : "") +
          '<a class="brand" href="#/" data-link>' +
            brandMark() +
            '<span class="brand-title">Meine Rezepte</span>' +
          "</a>" +
          (right || "") +
        "</div>" +
      "</header>"
    );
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

  function openDialog({ title, text, actions }) {
    const buttons = actions
      .map((action, i) => {
        const cls = "btn " + (action.className || "btn-ghost");
        return (
          '<button type="button" class="' +
          cls +
          '" data-dialog-action="' +
          i +
          '">' +
          escapeHtml(action.label) +
          "</button>"
        );
      })
      .join("");

    dialogRoot.innerHTML =
      '<div class="dialog-backdrop" role="presentation">' +
        '<div class="dialog-card" role="dialog" aria-modal="true" aria-labelledby="dialog-title">' +
          '<h2 id="dialog-title">' + escapeHtml(title) + "</h2>" +
          '<p>' + escapeHtml(text) + "</p>" +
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

  /* ---------- views ---------- */

  function renderList() {
    const recipes = getRecipes();
    const right =
      '<a class="btn btn-quiet" href="#/backup" data-link>Backup</a>';

    let body;
    if (recipes.length === 0) {
      body =
        '<div class="empty" id="empty-state">' +
          '<div class="empty-emoji" aria-hidden="true">🍲</div>' +
          "<h2>Noch keine Rezepte</h2>" +
          "<p>Leg dein erstes Rezept an — Titel, Zutaten und Zubereitung, fertig.</p>" +
          '<a class="btn btn-primary" href="#/neu" data-link>Neues Rezept</a>' +
        "</div>";
    } else {
      body =
        '<ul class="recipe-list">' +
        recipes
          .map((recipe) => {
            const count = linesOf(recipe.ingredients).length;
            return (
              '<li>' +
                '<a class="recipe-card" href="#/rezept/' + encodeURIComponent(recipe.id) + '" data-link>' +
                  "<h2>" + escapeHtml(recipe.title) + "</h2>" +
                  '<p class="recipe-meta">' + escapeHtml(pluralZutaten(count)) + "</p>" +
                "</a>" +
              "</li>"
            );
          })
          .join("") +
        "</ul>";
    }

    appEl.innerHTML =
      renderTopbar({ right }) +
      '<main class="main">' +
        '<div class="wrap">' +
          '<div class="page-head">' +
            "<div>" +
              "<h1>Alle Rezepte</h1>" +
              (recipes.length
                ? '<p class="lede">' + recipes.length + (recipes.length === 1 ? " Rezept" : " Rezepte") + "</p>"
                : "") +
            "</div>" +
            (recipes.length
              ? '<a class="btn btn-primary btn-block" href="#/neu" data-link>Neues Rezept</a>'
              : "") +
          "</div>" +
          body +
        "</div>" +
      "</main>";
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

    const ingredients = linesOf(recipe.ingredients);
    const steps = linesOf(recipe.instructions);

    const ingredientBlock = ingredients.length
      ? "<ul class=\"ingredient-list\">" +
        ingredients.map((item) => "<li>" + escapeHtml(item) + "</li>").join("") +
        "</ul>"
      : '<p class="muted">Keine Zutaten angegeben.</p>';

    const stepBlock = steps.length
      ? "<ol class=\"step-list\">" +
        steps.map((item) => "<li><span>" + escapeHtml(item) + "</span></li>").join("") +
        "</ol>"
      : '<p class="muted">Keine Zubereitung angegeben.</p>';

    appEl.innerHTML =
      renderTopbar({ back: "#/" }) +
      '<main class="main"><div class="wrap" id="recipe-detail">' +
        '<h1 class="recipe-title">' + escapeHtml(recipe.title) + "</h1>" +
        '<div class="detail-actions">' +
          '<a class="btn btn-primary" href="#/bearbeiten/' + encodeURIComponent(recipe.id) + '" data-link>Bearbeiten</a>' +
          '<button type="button" class="btn btn-danger" data-delete="' + escapeHtml(recipe.id) + '">Löschen</button>' +
        "</div>" +
        '<section class="section">' +
          "<h2>Zutaten</h2>" +
          ingredientBlock +
        "</section>" +
        '<section class="section">' +
          "<h2>Zubereitung</h2>" +
          stepBlock +
        "</section>" +
      "</div></main>";
  }

  function renderForm(id) {
    const existing = id ? getRecipe(id) : null;
    if (id && !existing) {
      go("#/");
      showToast("Dieses Rezept gibt es nicht mehr.");
      return;
    }

    const isEdit = Boolean(existing);
    const title = isEdit ? existing.title : "";
    const ingredients = isEdit ? existing.ingredients : "";
    const instructions = isEdit ? existing.instructions : "";

    appEl.innerHTML =
      renderTopbar({ back: existing ? "#/rezept/" + encodeURIComponent(existing.id) : "#/" }) +
      '<main class="main"><div class="wrap">' +
        "<div class=\"page-head\"><h1>" + (isEdit ? "Rezept bearbeiten" : "Neues Rezept") + "</h1></div>" +
        '<form class="form" id="recipe-form" novalidate>' +
          (existing ? '<input type="hidden" name="recipe-id" value="' + escapeHtml(existing.id) + '">' : "") +
          '<div class="field">' +
            '<label for="field-title">Titel</label>' +
            '<input id="field-title" name="title" type="text" required maxlength="200" autocomplete="off" placeholder="z. B. Rösti mit Ei">' +
            '<div class="field-error" id="title-error"></div>' +
          "</div>" +
          '<div class="field">' +
            '<label for="field-ingredients">Zutaten</label>' +
            '<p class="hint">Eine Zutat pro Zeile.</p>' +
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
              (existing ? "#/rezept/" + encodeURIComponent(existing.id) : "#/") +
            '">Abbrechen</button>' +
          "</div>" +
        "</form>" +
      "</div></main>";

    const form = document.getElementById("recipe-form");
    document.getElementById("field-title").value = title;
    document.getElementById("field-ingredients").value = ingredients;
    document.getElementById("field-instructions").value = instructions;
    document.getElementById("field-title").focus();
  }

  function renderBackup() {
    appEl.innerHTML =
      renderTopbar({ back: "#/" }) +
      '<main class="main"><div class="wrap">' +
        '<div class="page-head"><h1>Backup</h1></div>' +
        '<p class="lede" style="margin-bottom:20px">Deine Rezepte bleiben in diesem Browser gespeichert. Damit nichts verloren geht, sichere sie ab und zu als Datei.</p>' +
        '<section class="backup-card">' +
          "<h2>Exportieren</h2>" +
          "<p>Speichert alle Rezepte als JSON-Datei auf deinem Gerät.</p>" +
          '<button type="button" class="btn btn-primary" id="btn-export">Rezepte exportieren</button>' +
        "</section>" +
        '<section class="backup-card">' +
          "<h2>Importieren</h2>" +
          "<p>Laedt Rezepte aus einer zuvor exportierten Datei. Du kannst sie zu den bisherigen hinzufügen oder alle ersetzen.</p>" +
          '<button type="button" class="btn btn-ghost" id="btn-import">Rezepte importieren</button>' +
          '<input class="file-input" id="import-file" type="file" accept="application/json,.json">' +
        "</section>" +
      "</div></main>";
  }

  function render() {
    closeDialog();
    const route = parseRoute();
    if (route.name === "list") renderList();
    else if (route.name === "detail") renderDetail(route.id);
    else if (route.name === "form") renderForm(route.id);
    else if (route.name === "backup") renderBackup();
    else renderList();

    window.scrollTo(0, 0);
  }

  /* ---------- form / backup actions ---------- */

  function onSubmitRecipe(form) {
    const titleInput = document.getElementById("field-title");
    const ingredientsInput = document.getElementById("field-ingredients");
    const instructionsInput = document.getElementById("field-instructions");
    const idInput = form.querySelector('input[name="recipe-id"]');
    const title = String(titleInput.value || "").trim();
    const errorEl = document.getElementById("title-error");
    if (!title) {
      if (errorEl) errorEl.textContent = "Bitte gib einen Titel ein.";
      titleInput.focus();
      return;
    }
    if (errorEl) errorEl.textContent = "";

    const existingId = idInput ? idInput.value : "";
    const existing = existingId ? getRecipe(existingId) : null;
    const recipe = {
      id: existing ? existing.id : newId(),
      title,
      ingredients: String(ingredientsInput.value || "").replace(/\r\n/g, "\n"),
      instructions: String(instructionsInput.value || "").replace(/\r\n/g, "\n"),
      createdAt: existing ? existing.createdAt : nowIso(),
      updatedAt: nowIso()
    };
    upsertRecipe(recipe);
    showToast("Rezept gespeichert.");
    go("#/rezept/" + encodeURIComponent(recipe.id));
  }

  function confirmDelete(id) {
    const recipe = getRecipe(id);
    if (!recipe) return;
    openDialog({
      title: "Rezept löschen?",
      text: "«" + recipe.title + "» wird unwiderruflich gelöscht.",
      actions: [
        {
          label: "Abbrechen",
          className: "btn-ghost",
          onClick: () => {}
        },
        {
          label: "Ja, löschen",
          className: "btn-danger",
          onClick: () => {
            deleteRecipe(id);
            showToast("Rezept gelöscht.");
            go("#/");
          }
        }
      ]
    });
  }

  function exportRecipes() {
    const store = loadStore();
    const payload = {
      version: STORAGE_VERSION,
      exportedAt: nowIso(),
      recipes: store.recipes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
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
  }

  function parseBackupPayload(text) {
    let data;
    try {
      data = JSON.parse(text);
    } catch (err) {
      throw new Error("invalid-json");
    }

    let list;
    if (data && typeof data === "object" && Array.isArray(data.recipes)) {
      list = data.recipes;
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
      const ingredients = entry.ingredients != null ? String(entry.ingredients) : "";
      const instructions =
        entry.instructions != null
          ? String(entry.instructions)
          : entry.zubereitung != null
            ? String(entry.zubereitung)
            : "";
      cleaned.push({
        id: typeof entry.id === "string" && entry.id.trim() ? entry.id.trim() : newId(),
        title,
        ingredients,
        instructions,
        createdAt: typeof entry.createdAt === "string" ? entry.createdAt : nowIso(),
        updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : nowIso()
      });
    }

    if (list.length > 0 && cleaned.length === 0) {
      throw new Error("no-valid-recipes");
    }
    return cleaned;
  }

  function mergeRecipes(incoming) {
    const store = loadStore();
    const byId = new Map(store.recipes.map((r) => [r.id, r]));
    let added = 0;
    let updated = 0;
    for (const recipe of incoming) {
      if (byId.has(recipe.id)) {
        byId.set(recipe.id, recipe);
        updated += 1;
      } else {
        byId.set(recipe.id, recipe);
        added += 1;
      }
    }
    saveStore({ version: STORAGE_VERSION, recipes: Array.from(byId.values()) });
    return { added, updated, total: incoming.length };
  }

  function describeImport(result, replaced) {
    if (replaced) {
      const n = result.total;
      if (n === 0) return "Alle Rezepte wurden durch die Datei ersetzt (0 Rezepte).";
      if (n === 1) return "1 Rezept wurde importiert. Die bisherigen wurden ersetzt.";
      return n + " Rezepte wurden importiert. Die bisherigen wurden ersetzt.";
    }
    const parts = [];
    if (result.added) parts.push(result.added === 1 ? "1 neu" : result.added + " neu");
    if (result.updated) parts.push(result.updated === 1 ? "1 aktualisiert" : result.updated + " aktualisiert");
    if (parts.length === 0) return "Keine Änderungen. Die Rezepte waren schon vorhanden.";
    return "Import abgeschlossen: " + parts.join(", ") + ".";
  }

  function applyImport(incoming, mode) {
    if (mode === "replace") {
      replaceAllRecipes(incoming);
      showToast(describeImport({ total: incoming.length }, true));
    } else {
      const result = mergeRecipes(incoming);
      showToast(describeImport(result, false));
    }
    go("#/");
    render();
  }

  function askImportMode(incoming) {
    const countLabel =
      incoming.length === 0
        ? "Die Datei enthält keine Rezepte."
        : incoming.length === 1
          ? "Die Datei enthält 1 Rezept."
          : "Die Datei enthält " + incoming.length + " Rezepte.";

    if (incoming.length === 0) {
      openDialog({
        title: "Keine Rezepte in der Datei",
        text: countLabel + " Es wird nichts geändert.",
        actions: [{ label: "Schliessen", className: "btn-primary", onClick: () => {} }]
      });
      return;
    }

    openDialog({
      title: "Rezepte importieren",
      text:
        countLabel +
        " Wie sollen sie übernommen werden? «Hinzufügen» ergaenzt deine bisherigen Rezepte (gleiche Rezepte werden aktualisiert). «Ersetzen» behält nur die Rezepte aus der Datei.",
      actions: [
        {
          label: "Zu den bisherigen hinzufügen",
          className: "btn-primary",
          onClick: () => applyImport(incoming, "merge")
        },
        {
          label: "Alle bisherigen ersetzen",
          className: "btn-danger",
          onClick: () => applyImport(incoming, "replace")
        },
        {
          label: "Abbrechen",
          className: "btn-ghost",
          onClick: () => {}
        }
      ]
    });
  }

  async function onImportFile(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const incoming = parseBackupPayload(text);
      askImportMode(incoming);
    } catch (err) {
      const message =
        err && err.message === "no-valid-recipes"
          ? "In der Datei wurden keine gültigen Rezepte gefunden. Ein Rezept braucht mindestens einen Titel."
          : "Die Datei ist kein gültiges Backup. Bitte wähle eine JSON-Datei, die von dieser App exportiert wurde.";
      openDialog({
        title: "Import nicht möglich",
        text: message,
        actions: [{ label: "Schliessen", className: "btn-primary", onClick: () => {} }]
      });
    }
  }

  /* ---------- events ---------- */

  document.addEventListener("click", (event) => {
    const goBtn = event.target.closest("[data-go]");
    if (goBtn) {
      event.preventDefault();
      go(goBtn.getAttribute("data-go"));
      return;
    }

    const link = event.target.closest("[data-link]");
    if (link && link.getAttribute("href")) {
      // let hash navigation work normally
      return;
    }

    const del = event.target.closest("[data-delete]");
    if (del) {
      event.preventDefault();
      confirmDelete(del.getAttribute("data-delete"));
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
      const file = event.target.files && event.target.files[0];
      onImportFile(file);
    }
  });

  document.addEventListener("submit", (event) => {
    if (event.target.id === "recipe-form") {
      event.preventDefault();
      onSubmitRecipe(event.target);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && dialogRoot.innerHTML) {
      closeDialog();
    }
  });

  window.addEventListener("hashchange", render);

  /* ---------- boot ---------- */

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./sw.js").catch((err) => {
        console.warn("Service Worker nicht registriert:", err);
      });
    });
  }

  render();
})();
