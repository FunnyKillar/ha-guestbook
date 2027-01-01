# Changelog

Alle wesentlichen Änderungen an diesem Projekt werden in dieser Datei dokumentiert.

## [Unreleased]
### Added
- Home Assistant Integration unter `custom_components/guestbook/` (`__init__.py`, `const.py`, `store.py`, `server.py`, `config_flow.py`, `sensor.py`, `manifest.json`, `strings.json`, `translations/en.json`, `translations/de.json`) sowie `hacs.json` und `README.md` für HACS-/Marketplace-Kompatibilität.
- `GuestbookStore` (`store.py`) mit asynchroner JSON-Persistenz (`asyncio.Lock`, atomares Schreiben per `os.replace` / HA `Store`), Eingabe-Validierung und Base64-PNG-Prüfung.
- Öffentlicher `aiohttp`-Webserver (`server.py`) auf `0.0.0.0:<port>` (Standard `8099`) mit relativen Endpunkten `GET /api/config`, `GET /api/entries` und `POST /api/entries`.
- Öffentliche, offline-fähige Gästebuch-Web-UI (`www/guest/index.html`, `style.css`, `app.js`) mit 3 umschaltbaren Themes (`toilet`, `wedding`, `party`), Emoji-Auswahl, Theme-spezifischen Zusatzfeldern, HTML5-Canvas-Zeichenpad und XSS-sicherem DOM-Rendering (`textContent`).
- Geschützte Home-Assistant-Admin-Endpunkte (`/api/guestbook_admin/state`, `/api/guestbook_admin/config`, `/api/guestbook_admin/entries/{entry_id}`), Seitenleisten-Panel (`www/ha/guestbook-admin-panel.js`), Dashboard-Sensor (`sensor.guestbook_entries`) und Lovelace-Karte (`www/ha/guestbook-card.js`).
- Unit-Tests für Store und Server in `tests/test_store.py`, `tests/test_server.py` und `tests/_loader.py`.
- Read-only Photo-Wall-Dashboard (`/Dashboard` / `/dashboard` in `server.py`, `www/guest/dashboard.html`, `www/guest/dashboard.js`) im Polaroid-Grid ohne Eingabeformular mit Auto-Refresh (10s) für Tablet/TV/Kiosk-Anzeigen.
- Drag-&-Drop-Sortierung (`⋮⋮`-Handle) sowie Touch-freundliche `↑`/`↓`-Buttons für Stimmungen (`_draftMoods`) und Formular-Felder/Fragen (`_draftExtraFields`) im HA-Admin-Panel (`www/ha/guestbook-admin-panel.js`).
- 5 rotierende Badezimmer-Fliesen-Hintergründe (1980er Bahama-Beige, 1990er Weiß/Mint, 2000er Glasmosaik, 2010er Metro-Subway, 2020er Salbei-Hexagon) für das `/Dashboard` im `toilet`-Theme (`style.css`, `dashboard.html`, `dashboard.js`) sowie konfigurierbare `tile_era`-Einstellung (`all`, `plain`, `1980s`–`2020s`) in Backend (`const.py`, `store.py`, `server.py`, `__init__.py`) und Admin-Panel (`guestbook-admin-panel.js`).
- `Agent.md` mit den Projektregeln, Architektur-Leitlinien und Sicherheitsvorgaben erstellt.
- `Changelog.md` initialisiert.

### Changed
- 6 neue 1–5-Bewertungszeilen (`type: "rating"`: `Hygiene`, `Wasserkomfort`, `Sauberkeit`, `Toilettenpapier`, `Gerüche`, `Beleuchtung`) als `.rating-matrix` im `toilet`-Design anstelle des bisherigen `Bewertung`-(Klopapierrollen-)Dropdowns ergänzt (`const.py`, `store.py`, `www/guest/app.js`, `style.css`, `www/ha/guestbook-admin-panel.js`); `MAX_EXTRA_ITEMS` auf `16` erhöht.
- 2-Spalten-Stimmungsauswahl (`mood_groups`, z. B. „Vor dem Kacken“ oben / „Nach dem Kacken“ darunter im `toilet`-Design, vertikal gestapelte Gruppen mit horizontal nebeneinander angeordneten Smiley-Buttons `😍 😁 😊 🤔 😐 😒 😢` und `☐`/`☑`-Auswahl sowie `MAX_MOOD_LEN = 64` für kombinierte Stimmungen wie `😍 → 😁`) in Backend (`const.py`, `store.py`, `server.py`, `__init__.py`), öffentlicher Web-UI (`www/guest/app.js`, `style.css`) und HA-Admin-Panel (`www/ha/guestbook-admin-panel.js`) ergänzt.
- Zeitstempel-Formatierung (`formatTime`) in der öffentlichen Web-UI (`www/guest/app.js`, `www/guest/dashboard.js`) auf exakte Datums- und Uhrzeitangabe (`TT.MM.JJJJ, HH:MM`) statt relativer Angaben umgestellt.
- Persistenz in `custom_components/guestbook/store.py` auf SQLite-Datenbanken (`.db` unter `guestbook/<theme>.db` mit `WAL`-Modus, `asyncio.Lock` + `asyncio.to_thread` und einmaliger Migration aus dem bisherigen JSON-`Store`) umgestellt; `MAX_EXTRA_ITEMS = 12` und `MAX_EXTRA_VAL_LEN = 250` in `const.py` erhöht.
- Stimmungs-Buttons („Stimmung“) in `custom_components/guestbook/www/guest/app.js` und `style.css` für alle drei Themes (`toilet`, `wedding`, `party`) als gut lesbare Pill-Buttons mit Emoji + kurzem deutschem Label und deutlich hervorgehobenem Aktiv-Zustand (`aria-checked="true"`) gestaltet.
- Stimmungen (`moods`) und Formular-Felder/Fragen (`extra_fields`) pro Gästebuch-Design im Backend (`const.py`, `store.py`, `server.py`, `__init__.py`), in der öffentlichen Web-UI (`www/guest/app.js` dynamisch über `GET /api/config`) und im HA-Admin-Panel (`www/ha/guestbook-admin-panel.js` zum Bearbeiten, Hinzufügen und Löschen) konfigurierbar gemacht.
- Klo-Design (`toilet`) in `custom_components/guestbook/www/guest/` (`app.js`, `dashboard.js`, `toilet-comics.js`, `index.html`, `dashboard.html`, `style.css`) um 4 neue humorvolle Fragen (`Song`, `Akustik` mit Label „Wie bewertest du deine Akustik?“ als erweitertes `<select>`-Dropdown mit 8 Auswahlmöglichkeiten, `Vergessen` mit Beispiel-Platzhalter, `Ausrede`) und ein animiertes 3D-Comic-Maskottchen unten rechts (10 rotierende Tiere auf dem Klo aus `toilet-comics.js`, Klick-/Auto-Wechsel alle 12s, ohne Text-Überschrift) erweitert.
- Architektur auf drei unabhängige Gästebücher pro Design (`toilet`, `wedding`, `party`) mit jeweils eigener Datenbank (`guestbook_<theme>`), eigenem Aktivierungs-Toggle, Reset-Funktion (`clear_entries()`) und dediziertem Port im Bereich `60000–65535` (Standard: `60001`, `60002`, `60003`) umgestellt.
- Drei separate Home-Assistant-Sensoren (`sensor.guestbook_toilet_entries`, `sensor.guestbook_wedding_entries`, `sensor.guestbook_party_entries`) sowie erweiterte Admin-Endpunkte (`/api/guestbook_admin/state`, `/api/guestbook_admin/config`, `/api/guestbook_admin/entries/{theme}/{entry_id}`, `/api/guestbook_admin/reset/{theme}`) und angepasste Admin-/Karten-UI (`www/ha/guestbook-admin-panel.js`, `www/ha/guestbook-card.js`).
- Unit-Tests in `tests/test_store.py` und `tests/test_server.py` um Theme-DB-Isolation, `clear_entries()`, Port-Validierung (`60000–65535`) und Enable/Disable-Erhalt von Einträgen erweitert.
- Zeichenfläche in der öffentlichen Web-UI (`www/guest/index.html`, `www/guest/style.css`) auf ein höheres 4:3-Seitenverhältnis (`560x420` / `aspect-ratio: 4 / 3`) angepasst.
- Zeichnungs-Vorschaubilder in `www/ha/guestbook-admin-panel.js` und `www/ha/guestbook-card.js` mit einer vergrößerten Lightbox-/Modal-Ansicht (Schließen-Button, Backdrop-Klick und `Escape`-Taste) ausgestattet.

### Fixed
- Automatisches Cache-Busting (`?v=<mtime>`) in `custom_components/guestbook/__init__.py` (`_versioned_static_url`) für `guestbook-card.js` und `guestbook-admin-panel.js`, damit Home Assistant nach Updates stets die aktuelle Frontend-Version lädt.
- Migration älterer `ConfigEntry`-Daten in `custom_components/guestbook/__init__.py` (`async_setup_entry`): ungültige oder veraltete Ports (z. B. `8099`) außerhalb von `60000–65535` fallen mit Warnlog auf `DEFAULT_PORTS[initial_theme]` zurück und aktualisieren `entry.data`.
