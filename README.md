# Sternstunden

Halte jeden Tag einen schönen Moment fest. Er bekommt einen echten Stern, der heute Abend über dir steht.
Momente mit demselben Thema wachsen zu eigenen Sternbildern zusammen, und mit der Familie teilst du sie an einem gemeinsamen Himmel.

- **iPhone und Browser:** <https://banananabob.github.io/sternstunden/>. In Safari auf *Teilen* und dann *Zum Home-Bildschirm* tippen.
- **Android:** [neueste APK](https://github.com/BanananaBob/sternstunden/releases/latest) laden, öffnen, installieren.

## Was sie kann

- Echter Himmel für deinen genauen Ort: Adresse, Ortsname, Koordinaten oder GPS
- Momente mit Foto, einem Stern gewidmet, jederzeit änderbar und löschbar; Rückschau von Stern zu Stern mit Klang; Jahresübersicht
- **Kreise** aus Familio und der Einkaufsliste: einzelne Momente teilen, mitleuchten, gemeinsame Rückschau
- **Himmelsweiser:** Handy in den Himmel halten, die Karte folgt; ein Pfeil führt zu deinem Stern
- Wolkenvorhersage für die Nacht, Planeten, Sternschnuppen, Finsternisse, Rotlicht
- Erinnerung am Abend (Android: Mitteilung, sonst als Kalendertermin)
- Läuft ohne Internet; nur Teilen, Wetter und Adresssuche brauchen es

## Einmalig einrichten

1. **Web-App:** *Settings › Pages* › Source *Deploy from a branch* › Branch **`gh-pages`**, Ordner **`/ (root)`** › Save.
   Kostenlos geht das nur in einem öffentlichen Repository.
2. **APK:** Unter *Settings › Secrets and variables › Actions* zwei Secrets anlegen:
   `KEYSTORE_B64` (Inhalt von `KEYSTORE_B64.txt`) und `KEYSTORE_PASS` (Inhalt von `passwort.txt`).
   Die Dateien gehören **nicht** ins Repository. Gut aufheben: Nur mit demselben Schlüssel lassen sich
   installierte Apps aktualisieren. Danach *Actions › Bauen und veröffentlichen › Run workflow*.
3. **Teilen:** `supabase/sternstunden.sql` einmal im Supabase-Projekt von Familio ausführen.
   Das Skript legt nur eigene Tabellen (`st_…`) an und kann gefahrlos wiederholt werden.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `web/` | die ganze App, ohne Bauschritt: `app.js` (Himmel, Oberfläche), `kreis.js` (Teilen, Fotos), `weiser.js` (Lagesensor) |
| `android/` | schmale Hülle um `web/` mit Sensor, Mitteilung und Teilen-Menü |
| `supabase/` | Tabellen und Funktionen fürs Teilen |
| `test/` | `app.test.js` (zwei Handys im Browser), `sql_test.sql` (Rechte) |
| `werkzeuge/` | `bauen.sh` stellt `dist/` zusammen, `offline.py` baut eine einzelne Datei; Skripte für Ortsliste, Kompasskorrektur und Symbol |

Tests lokal: Postgres-Datenbank mit den SQL-Skripten von Einkaufsliste, Familio und Sternstunden anlegen, dann
`psql … -f test/sql_test.sql` und `node test/app.test.js`.

## Datenschutz

Momente und Fotos liegen auf dem Gerät. Zum Server gehen nur Momente, die du ausdrücklich mit einem Kreis teilst;
lesen kann sie nur, wer zum Kreis gehört. Dein Ort wird nie geteilt. Bei der Adresssuche geht der Suchtext an
Photon (OpenStreetMap), für die Wolken ein auf etwa 10 km gerundeter Ort an Open-Meteo.

## Quellen

Astronomy Engine (Don Cross, MIT) · Sterndaten d3-celestial (Olaf Frohn, BSD-3, Text in `web/himmel.js`) ·
Orte GeoNames (CC BY 4.0) · Kompasskorrektur aus dem World Magnetic Model 2025 (NOAA/BGS) ·
Schriften Figtree und Newsreader (SIL OFL, Texte in `web/fonts/`) · Adressen Photon/OpenStreetMap · Wetter Open-Meteo
