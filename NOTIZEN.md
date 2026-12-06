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

**Einkauf: «Wie viel hast du schon?» (neu)**
- Auf eine Zutat in der Einkaufsliste tippen (auf den Text, nicht auf das Häkchen links) öffnet ein kleines Blatt: «Wie viel hast du schon?» mit Zahlenfeld. Bei g/kg und ml/dl/l gibt es eine Einheit zur Auswahl (vorgewählt die Einheit der Liste, Umrechnung wie beim Zusammenzählen), bei Stück, EL, TL usw. gilt dieselbe Einheit. Eingabe mit Komma oder Bruch (1,5 / ½) möglich.
- «Speichern»: die Zeile zeigt gross «noch 100 g Butter» und klein daneben «von 200 g». Knöpfe im Blatt: «Speichern», «Habe ich alles», «Zurücksetzen» (nur wenn etwas gemerkt ist), «Abbrechen». 0 eingeben = nichts gemerkt.
- «Habe ich alles» (oder Menge ≥ Bedarf): die Zeile wandert nach unten in den Abschnitt «Schon zuhause» (grün). Dort steht «du hast …» und der Knopf «Zurück auf die Liste» (macht es rückgängig). Zutaten ohne Menge («Salz nach Belieben») haben nur «Habe ich alles».
- Die Liste rechnet weiter live mit, wenn Gerichte oder Personen ändern. Die gemerkten Mengen gelten pro Zutat (Schlüssel = Stammwort der Zutat + Einheiten-Gruppe, z. B. `butter|mass`) und werden vom neuen Gesamtbedarf abgezogen. Wächst der Bedarf, steigt «noch …» entsprechend; ist die Menge ≥ Bedarf, steht die Zutat unter «Schon zuhause». «Habe ich alles» merkt sich die angezeigte Menge, nicht «alles für immer».
- «Neue Einkaufsliste» (mit Rückfrage «Neue Einkaufsliste starten?» / «Ja, neue Liste»): leert Gerichte, Personenzahlen, Haken und alle gemerkten Mengen. Rezepte und die gemerkten Abteilungen bleiben.
- Gespeichert im Einkaufs-Zustand (`einkauf.have`, Mengen in g, ml bzw. Stück). Alte Stände ohne dieses Feld funktionieren unverändert. Export/Import nimmt `have` mit (wie die Einkaufs-Einstellungen); beim Hinzufügen-Import werden Werte pro Zutat überschrieben. Wird nicht per Online-Sync abgeglichen (wie die restliche Einkaufsliste).
- Rechenlogik in `lib.js` (`applyHave`, `needShown`, `parseAmount`, `haveToBase` …), Tests in `/workspace/rezepte-tests/unit.mjs` (Rechnung) und `have-e2e.mjs` (Browser). Der Server-Ordner hat eine eigene Kopie von `lib.js`; die Änderung ist nur ergänzend (zusätzliche Felder), der Server muss deshalb nicht neu veröffentlicht werden.

**Backup**
- Export: eine JSON-Datei mit Rezepten, Quellen-Link, Notizen, Fotos (als Base64) und den Einkaufs-Einstellungen. Dateiname mit Datum.
- Import: «zu den bisherigen hinzufügen» oder «alle ersetzen». Ungültige Dateien werden mit klarer Meldung abgelehnt.
- Alte Backups laufen weiter (fehlende Felder bekommen Standardwerte). Beim Hinzufügen bleiben vorhandene Notizen, Fotos und der Quellen-Link eines Rezepts erhalten, wenn die Datei sie nicht enthält.

**Online-Sync und KI-Anbindung (neu, lokal gebaut und getestet, noch nicht online)**
- Auf der Seite «Backup & Sync» gibt es den Bereich «Online-Sync»: Server-Adresse und geheimen Schlüssel einmal eintragen, «Speichern und verbinden». Die App prüft die Verbindung zuerst; ein falscher Schlüssel wird nicht gespeichert.
- Noch einfacher am Handy: einen Einrichtungs-Link (oder QR-Code) öffnen. Die App trägt Adresse und Schlüssel ein, prüft die Verbindung, speichert und entfernt den Schlüssel danach wieder aus der Adresszeile.
- Liegt die Seite als App auf dem Handy-Startbildschirm, hat sie einen eigenen Speicher (getrennt vom Safari) und der Einrichtungs-Link öffnet sich oft in Safari statt in der App. Darum gibt es unter «Online-Sync» das Feld «Einrichtungs-Link einfügen» und den Knopf «Verbinden»: den ganzen Link (oder nur den Teil nach #sync-setup=) einfügen. Die App füllt Adresse und Schlüssel aus, gleicht sofort ab und leert das Feld, damit der Schlüssel nicht sichtbar bleibt. Vorhandene Rezepte in diesem Browser werden dabei mit dem Server vereint, nichts wird überschrieben.
- Danach gleicht die App automatisch ab: beim Öffnen, kurz nach jedem Speichern/Löschen, wenn das Handy wieder online ist und wenn man zur App zurückwechselt. Dazu der Knopf «Jetzt synchronisieren» und eine Statuszeile (grün = synchronisiert mit Uhrzeit, rot = was nicht geklappt hat).
- Rezepte, die Grok Bot oder ChatGPT hinzufügen oder ändern, erscheinen nach dem Abgleich in der App (kurze Meldung, z. B. «Online-Sync: 1 neues Rezept»).
- «Online-Sync ausschalten» hört nur auf abzugleichen; alle Rezepte bleiben im Browser und auf dem Server.
- Ohne Einrichtung macht die App keine einzige Anfrage ins Internet und funktioniert genau wie vorher.

## Online-Sync: Aufbau

- **Server:** ein eigener kleiner Cloudflare Worker (Gratis-Plan) mit Workers KV als Speicher. Code im privaten Ordner `/workspace/rezepte-cloud` (eigenes Git, nicht auf GitHub).
  - `/api/rezepte` (GET/PUT): Abgleich mit der App. Schlüssel im Header (`Authorization: Bearer …`). Aus dem Browser nur von `https://ximsut.github.io` erlaubt (CORS).
  - `/mcp/<schlüssel>` und `/mcp` (mit Bearer-Header): MCP-Schnittstelle für Grok Bot und ChatGPT. Werkzeuge: `alle_rezepte_auflisten`, `rezepte_suchen`, `rezept_lesen`, `rezept_hinzufuegen`, `rezept_aendern` (auch Notiz anhängen), `einkaufsliste_erstellen`. **Kein Lösch-Werkzeug:** die KI kann nichts löschen.
- **Was wo liegt:**
  - Im Browser (wie bisher): alles, inkl. **Fotos** (IndexedDB) und **Einkaufsliste** (Auswahl, Haken, Abteilungen). Fotos und Einkaufsliste werden **nicht** synchronisiert.
  - Auf dem Server (KV): nur Rezeptdaten — Titel, Personen, Zutaten, Zubereitung, Notizen, Quellen-Link, Zeitstempel — plus eine Liste gelöschter Rezept-Nummern (Löschmarker).
  - Sync-Einstellungen im Browser unter `rezepte-sync-v1` (Adresse, Schlüssel, letzte Synchronisierung, Löschmarker).
- **Regeln beim Abgleich** (`sync-core.js`, von App und Server gemeinsam benutzt):
  - Pro Rezept gewinnt die zuletzt geänderte Fassung (`updatedAt`).
  - Löschen in der App setzt einen Löschmarker. Ein Rezept verschwindet überall nur, wenn der Löschmarker neuer ist als die letzte Änderung. Wird es nach dem Löschen woanders nochmals geändert, bleibt es erhalten (lieber einmal zu viel als verloren).
  - Erstes Verbinden mit schon vorhandenen Rezepten (auch aus Version 1) oder von einem zweiten Gerät: beide Seiten werden vereint, nichts wird überschrieben.
  - Vor jeder Änderung auf dem Server wird der bisherige Stand als Sicherungskopie in KV abgelegt; die letzten 10 bleiben (abrufbar unter `/api/backups`).
  - «Alle ersetzen» beim Datei-Import löscht nichts auf dem Server; Rezepte, die nur noch dort sind, kommen beim nächsten Abgleich zurück. Löschen geht bewusst nur einzeln über «Löschen».
- **Datenschutz:** Die Rezepte liegen dann zusätzlich bei Cloudflare (USA-Firma, Rechenzentren weltweit), geschützt durch den langen geheimen Schlüssel. Wer den Schlüssel bzw. die MCP-Adresse kennt, kann Rezepte lesen und ändern (nicht löschen) — also wie ein Passwort behandeln. Wenn Grok Bot oder ChatGPT ein Rezept benutzen, geht dessen Inhalt an den jeweiligen Anbieter. Fotos verlassen das Gerät nie. Der Schlüssel kann jederzeit gewechselt werden (neuer Schlüssel im Worker setzen, in der App und bei den KIs neu eintragen).
- **Gratis-Grenzen** (Cloudflare Free): KV erlaubt 1000 Schreibvorgänge pro Tag; ein Abgleich ohne Änderung schreibt nichts, eine Änderung braucht etwa 3–4 Schreibvorgänge (inkl. Sicherungskopie). Reicht für den privaten Gebrauch gut.

## Entscheidungen

- **Speicherort:** Rezepte, Notizen und Einkaufs-Einstellungen im Browser (localStorage, Schlüssel `rezepte-v2`). Bei einem Wechsel von Gerät oder Browser sind sie weg, deshalb das Backup. Daran erinnern, wenn ein Umbau die Daten betrifft.
- **Fotos in IndexedDB** (Datenbank `rezepte-fotos`), nicht in localStorage: dort ist der Platz zu klein. Im Rezept steht nur die Foto-Nummer.
- **Umzug von Version 1:** Beim ersten Start liest die App `rezepte-v1`, ergänzt Standardwerte (4 Personen, keine Notizen/Fotos) und schreibt nach `rezepte-v2`. `rezepte-v1` bleibt unangetastet als Sicherheitskopie liegen.
- Bei alten Rezepten ist «4 Personen» nur eine Annahme. Wer es genauer will, stellt es im Bearbeiten-Formular richtig.
- **Einkauf:** Mengen mit Bereich (2-3 Eier) zählen mit dem oberen Wert. Zutaten mit Stück-Angabe und solche mit Gramm bleiben getrennte Zeilen (z. B. «2 Tomaten» und «200 g Tomaten»). «Salz nach Belieben» entfällt, wenn «1 Prise Salz» schon in der Liste steht.
- **Rezept einfügen ohne Hilfsserver:** Der Text wird nur im Browser aufgeteilt, es wird keine Webseite im Hintergrund geladen. Ein späteres automatisches Übernehmen über einen Hilfsserver bleibt möglich, ist aber nicht gebaut.
- Keine Frameworks, kein Build-Schritt, keine externen Schrift- oder Code-Quellen, keine laufenden Kosten.
- Dateien: `index.html`, `styles.css`, `lib.js` (Rechenlogik, Abteilungen), `sync-core.js` (Abgleich-Regeln, auch im Server benutzt), `app.js` (Oberfläche und Speicher), `sw.js` (Offline), `manifest.json`.
- Ändert sich `lib.js` oder `sync-core.js`, im Server-Ordner `npm run sync-shared` ausführen und den Server neu veröffentlichen.
- Tests liegen ausserhalb der App in `/workspace/rezepte-tests` (`unit.mjs`, `parser.mjs`, Browser-Tests, `sync-e2e.mjs` für App + Server + MCP). Screenshots in `/workspace/rezepte-app-screens`.
- **Hosting:** Die App ist kostenlos online über GitHub Pages, öffentliches Repository (nur der Programm-Code, keine Rezepte).
  - Adresse: https://ximsut.github.io/rezepte-app/
  - Repository: https://github.com/XimSut/rezepte-app
  - GitHub Pages liefert den Ordner von Zweig `main` aus (Wurzelverzeichnis).
  - **Aktualisieren:** Änderungen committen und `git push` auf `main`. GitHub Pages baut die Seite automatisch neu; nach einer oder zwei Minuten ist die neue Version unter der gleichen Adresse sichtbar.
  - Rezepte, Notizen, Fotos und die Einkaufsliste bleiben weiterhin nur im jeweiligen Browser. Auf einem neuen Gerät oder in einem anderen Browser startet die App leer — Backup-Datei mitnehmen und importieren. Ein Wechsel des Browsers auf demselben Handy zählt auch als «anderes Gerät».

## Offene Fragen

- Die Seite kann auf dem Handy-Startbildschirm und am Mac als Lesezeichen oder Dock-Verknüpfung liegen. Die Startbildschirm-App auf dem iPhone hat einen eigenen Speicher: dort den Einrichtungs-Link unter «Backup & Sync» einfügen, nicht nur in Safari öffnen.
- Online-Sync: Cloudflare-Konto fertig? Dann den Server veröffentlichen und die App-Änderung hochladen (siehe `/workspace/rezepte-cloud/README.md`).
- ChatGPT: Eigene MCP-Server mit Schreibrechten gibt es laut OpenAI nur in Business/Enterprise/Edu; Pro nur Lesen, Plus unklar. Welches ChatGPT-Abo hast du?
- Möchtest du später ein automatisches Einlesen über einen Hilfsserver (die Webseite selbst holen lassen), oder reicht das Einfügen per Text?
- Sind die Abteilungen im Einkauf so richtig, oder fehlt dir eine Zutat in der Stichwortliste?
- Soll die Einkaufsliste später auch teilbar oder druckbar sein?
