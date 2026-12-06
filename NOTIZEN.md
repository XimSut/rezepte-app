# Meine Rezepte — Notizen

## Was die erste Version kann

- Rezeptliste mit Titel und kurzer Info (Anzahl Zutaten). Wenn noch nichts da ist, erscheint ein freundlicher Hinweis.
- Rezept anlegen, bearbeiten und löschen (Löschen erst nach Rückfrage).
- Felder: Titel, Zutaten (eine pro Zeile), Zubereitung (ein Schritt pro Zeile, wird nummeriert).
- Detailansicht: Zutaten als Liste, Schritte nummeriert, gut lesbar am Handy.
- Backup: alle Rezepte als JSON-Datei exportieren (Dateiname mit Datum). Import aus einer solchen Datei, mit der Wahl «zu den bisherigen hinzufügen» oder «alle ersetzen». Ungültige Dateien werden abgelehnt, mit einer klaren Meldung.

Die Seite ist mobil zuerst gebaut, funktioniert am Computer gleich, und lässt sich auf den Handy-Startbildschirm legen (PWA, auch offline nutzbar).

## Entscheidungen

- Die Rezepte liegen im Browser (localStorage, Schlüssel `rezepte-v1`), nicht auf einem Server. Wechselt man das Gerät, den Browser oder die Speicherdaten, sind sie weg — deshalb ist das Backup wichtig. Bitte ab und zu exportieren und die Datei sicher aufbewahren.
- Noch nicht im Internet veröffentlicht. Die Dateien liegen auf dem Computer im Ordner `/workspace/rezepte-app`.
- Keine Frameworks, kein Build-Schritt, keine externen Schrift- oder Code-Quellen: eine einfache, schnelle Web-App ohne laufende Kosten.

## Offene Fragen

- Soll die Seite online erreichbar sein, damit du sie am Handy öffnen kannst? (zum Beispiel kostenlos über GitHub Pages oder Netlify — die Anmeldung machst du selbst)
- Was soll als Nächstes kommen?
