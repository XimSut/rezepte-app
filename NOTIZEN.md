# Meine Rezepte — Notizen

## Was die App kann

**Rezepte**
- Rezeptliste (Titel, Personen, Anzahl Zutaten), freundlicher Hinweis, wenn noch nichts da ist.
- Rezept anlegen, bearbeiten, löschen (Löschen erst nach Rückfrage, inkl. Notizen und Fotos).
- Felder: Titel, Für wie viele Personen (Standard 4), Link zur Webseite (Quelle, optional), Zutaten (eine pro Zeile), Zubereitung (ein Schritt pro Zeile, wird nummeriert).
- Detailansicht, gut lesbar am Handy. Ist ein Quellen-Link hinterlegt, erscheint «Original ansehen» (öffnet in einem neuen Tab).

**Portionen (neu)**
- In der Detailansicht mit + und − die Personenzahl ändern, alle Mengen rechnen sich um. «Zurücksetzen» geht zurück auf die Original-Personenzahl.
- Erkennt Mengen wie `200 g Mehl`, `1,5 dl Milch`, `2 Eier`, `1/2 TL Salz`, `1½ Zwiebeln`, `2-3 EL Öl`, `ca. 250 g Reis`. Zeilen ohne Zahl («Salz nach Belieben») bleiben, wie sie sind.
- Schön gerundet, Schweizer Schreibweise (Dezimalkomma): Stück, Löffel, Prisen in Halben, Vierteln, Dritteln (¼ ½ ¾ ⅓ ⅔); Gramm und Millilitern in sinnvollen Schritten; automatisch g ↔ kg und ml ↔ dl ↔ l; Einzahl/Mehrzahl (1 Ei, 3 Eier).
- Die Umrechnung ist nur Ansicht. Das gespeicherte Rezept bleibt unverändert.

**Notizen und Fotos (neu)**
- Pro Rezept eine Liste mit Notizen, jede mit Datum und Uhrzeit (neueste oben). Hinzufügen und löschen (mit Rückfrage).
- Fotos aus Kamera oder Galerie hinzufügen, antippen = gross ansehen, dort löschen (mit Rückfrage).
- Fotos werden im Browser verkleinert (längste Seite max. 1280 px, JPEG, Qualität 0.8).

**Rezept einfügen (neu)**
- Neben «Neues Rezept» gibt es «Rezept einfügen»: einen grossen Textbereich, in den man den von einer Webseite kopierten Rezepttext einfügt, plus ein optionales Link-Feld.
- Ein Parser teilt den Text in Titel, Personen (z. B. «Für 4 Personen», «4 Portionen», «Zutaten für 2»), Zutaten und Zubereitung auf. Erkennt deutsche und englische Überschriften (Zutaten, Zubereitung, Anleitung, So geht's, Ingredients, Instructions …), Mengen-Zeilen, nummerierte und mit Aufzählungszeichen versehene Schritte. Entfernt Spiegelstriche, Nummern und «Schritt 1». Wirft offensichtlichen Beitext weg (Werbung, Drucken, Bewertungen, leere Zeilen).
- Das Ergebnis erscheint im normalen Bearbeiten-Formular, vorausgefüllt. Erst nach «Speichern» wird etwas abgelegt — nichts passiert automatisch. Wenn der Parser wenig erkennt, füllt er trotzdem aus, was geht, und zeigt einen freundlichen Hinweis.
- Selbst getippte Rezepte funktionieren unverändert über «Neues Rezept».

**Einkauf** — zweiter Reiter (Handy: Leiste unten, Computer: oben)
- Gerichte antippen, Personenzahl pro Gericht einstellen. Daraus entsteht eine gemeinsame Einkaufsliste.
- Gleiche Zutaten werden zusammengezählt, auch bei verschiedenen Einheiten (500 g + 1 kg = 1,5 kg; 0,5 l + 5 dl = 1 l).
- Gruppiert nach Abteilung, in der Reihenfolge fürs Durchlaufen: Gemüse & Früchte, Brot & Backwaren, Fleisch & Fisch, Milchprodukte & Eier, Vorrat, Gewürze & Saucen, Tiefkühl, Getränke, Sonstiges.
- Abteilung wird automatisch aus einer deutschen Stichwortliste erkannt (auch Schweizer Wörter: Rüebli, Peperoni, Rahm, Quark, Poulet ...). Per Tippen auf das Pfeil-Symbol kann man sie ändern. Das wird pro Zutat gemerkt, «Wieder automatisch» nimmt es zurück.
- Artikel abhaken (bleibt gespeichert), «Haken entfernen» setzt alles zurück. Auswahl und Personenzahlen bleiben gespeichert.
- Am Computer stehen Auswahl und Liste nebeneinander.

**Backup**
- Export: eine JSON-Datei mit Rezepten, Quellen-Link, Notizen, Fotos (als Base64) und den Einkaufs-Einstellungen. Dateiname mit Datum.
- Import: «zu den bisherigen hinzufügen» oder «alle ersetzen». Ungültige Dateien werden mit klarer Meldung abgelehnt.
- Alte Backups laufen weiter (fehlende Felder bekommen Standardwerte). Beim Hinzufügen bleiben vorhandene Notizen, Fotos und der Quellen-Link eines Rezepts erhalten, wenn die Datei sie nicht enthält.

## Entscheidungen

- **Speicherort:** Rezepte, Notizen und Einkaufs-Einstellungen im Browser (localStorage, Schlüssel `rezepte-v2`). Bei einem Wechsel von Gerät oder Browser sind sie weg, deshalb das Backup. Daran erinnern, wenn ein Umbau die Daten betrifft.
- **Fotos in IndexedDB** (Datenbank `rezepte-fotos`), nicht in localStorage: dort ist der Platz zu klein. Im Rezept steht nur die Foto-Nummer.
- **Umzug von Version 1:** Beim ersten Start liest die App `rezepte-v1`, ergänzt Standardwerte (4 Personen, keine Notizen/Fotos) und schreibt nach `rezepte-v2`. `rezepte-v1` bleibt unangetastet als Sicherheitskopie liegen.
- Bei alten Rezepten ist «4 Personen» nur eine Annahme. Wer es genauer will, stellt es im Bearbeiten-Formular richtig.
- **Einkauf:** Mengen mit Bereich (2-3 Eier) zählen mit dem oberen Wert. Zutaten mit Stück-Angabe und solche mit Gramm bleiben getrennte Zeilen (z. B. «2 Tomaten» und «200 g Tomaten»). «Salz nach Belieben» entfällt, wenn «1 Prise Salz» schon in der Liste steht.
- **Rezept einfügen ohne Hilfsserver:** Der Text wird nur im Browser aufgeteilt, es wird keine Webseite im Hintergrund geladen. Ein späteres automatisches Übernehmen über einen Hilfsserver bleibt möglich, ist aber nicht gebaut.
- Keine Frameworks, kein Build-Schritt, keine externen Schrift- oder Code-Quellen, keine laufenden Kosten.
- Dateien: `index.html`, `styles.css`, `lib.js` (Rechenlogik, Abteilungen), `app.js` (Oberfläche und Speicher), `sw.js` (Offline), `manifest.json`.
- Tests liegen ausserhalb der App in `/workspace/rezepte-tests` (`unit.mjs`, `parser.mjs`, Browser-Tests). Screenshots in `/workspace/rezepte-app-screens`.
- **Hosting:** Die App ist kostenlos online über GitHub Pages, öffentliches Repository (nur der Programm-Code, keine Rezepte).
  - Adresse: https://ximsut.github.io/rezepte-app/
  - Repository: https://github.com/XimSut/rezepte-app
  - GitHub Pages liefert den Ordner von Zweig `main` aus (Wurzelverzeichnis).
  - **Aktualisieren:** Änderungen committen und `git push` auf `main`. GitHub Pages baut die Seite automatisch neu; nach einer oder zwei Minuten ist die neue Version unter der gleichen Adresse sichtbar.
  - Rezepte, Notizen, Fotos und die Einkaufsliste bleiben weiterhin nur im jeweiligen Browser. Auf einem neuen Gerät oder in einem anderen Browser startet die App leer — Backup-Datei mitnehmen und importieren. Ein Wechsel des Browsers auf demselben Handy zählt auch als «anderes Gerät».

## Offene Fragen

- Möchtest du die Seite auf dem Handy-Startbildschirm ablegen? (Im Browser-Menü «Zum Startbildschirm» bzw. «Add to Home Screen». Dann öffnet sie sich wie eine App.)
- Soll als Nächstes die Anbindung an Grok Bot / ChatGPT kommen, damit du Rezepte aus einem Chat übernehmen kannst?
- Möchtest du später ein automatisches Einlesen über einen Hilfsserver (die Webseite selbst holen lassen), oder reicht das Einfügen per Text?
- Sind die Abteilungen im Einkauf so richtig, oder fehlt dir eine Zutat in der Stichwortliste?
- Soll die Einkaufsliste später auch teilbar oder druckbar sein?
