[🇬🇧 English](README.md) | **🇩🇪 Deutsch**

# Elektronisches Gästebuch für Home Assistant

Ein lokal betriebenes Multi-Gästebuch für Home Assistant (HACS-kompatibel) mit drei unabhängigen Gästebüchern (`toilet`, `wedding`, `party`) — jedes mit eigener SQLite-Datenbank, eigenem Port im Bereich `60000–65535`, eigenem Aktivierungs-Schalter und Reset-Funktion.

## Features

- **Drei unabhängige Gästebücher (Standard-Ports `60001`–`60003`):**
  - `toilet` (Standard-Port `60001`) — Klo / WC (augenzwinkernd, inkl. zweispaltiger Stimmungs-Auswahl *Vor dem Kacken* / *Nach dem Kacken*, 6 Bewertungszeilen 1–5, Sitzungsdauer, Akustik, Songwunsch & rotierendem 3D-Comic-Maskottchen)
  - `wedding` (Standard-Port `60002`) — Hochzeit (leger-elegant, inkl. Tischnummer & Wunsch fürs Brautpaar)
  - `party` (Standard-Port `60003`) — Party (bunt & feierlich, inkl. Songwunsch & Drink-Level)
- **Öffentliche Gäste-Webseiten (`0.0.0.0:<port>`):** Ohne Home-Assistant-Login im lokalen WLAN aufrufbar, responsiv für Smartphone, Tablet und Kiosk. Relative API-Aufrufe — funktioniert problemlos mit lokalen DNS-Umschreibungen (Pi-hole, AdGuard, Reverse Proxy).
- **Fotowand-Dashboard (`/Dashboard`):** Read-only Polaroid-Ansicht mit Auto-Refresh (10s) für Tablet/TV/Kiosk – im `toilet`-Design mit 5 wählbaren oder automatisch wechselnden Badezimmer-Fliesen-Epochen (1980er–2020er), die optional auch im Formular (`/`) aktiviert werden können.
- **Zeichnen & Stimmungen:** Optionales HTML5-Canvas-Zeichenpad im 4:3-Format (PNG-Data-URL, max. 200 KB) und frei konfigurierbare Stimmungen & Fragen.
- **Aufgeräumtes Home Assistant Admin-Panel (4 Tabs):** Direkt in der Seitenleiste (**Gästebuch**), geschützt durch die reguläre HA-Authentifizierung:
  - **🔗 Zugang:** Gästebuch aktivieren/deaktivieren (Einträge bleiben erhalten), Links zu Formular & Dashboard direkt kopieren.
  - **📝 Einträge:** Einträge moderieren/löschen, als JSON exportieren, zurücksetzen sowie **Druck-Funktion** (komplettes Dashboard oder jede Karte einzeln im Polaroid-Format in **A3 / A4 / A5**, **Hochkant / Querformat**).
  - **⚙️ Einstellungen:** Port (`60000–65535`), Titel, Untertitel sowie Stimmungen, Stimmungs-Gruppen und Formular-Felder per Drag-&-Drop (`⋮⋮`) oder `↑`/`↓`-Buttons sortieren und anpassen.
  - **🎨 Theme-Editor (Wizard):** 3-stufiger Editor mit Schnell-Vorlagen (*Standard*, *Dunkel & Edel*, *Pastell & Sanft*, *Neon Party*), 6 Farben, Schriftart (inkl. *Monospace*), Eckenrundung, Rahmenstil, Schatten, Hintergrund-/Header-Bildupload, Fliesen-Epoche und Live-Vorschau.
- **Drei Sensoren & Lovelace-Karte:**
  - `sensor.guestbook_toilet_entries`
  - `sensor.guestbook_wedding_entries`
  - `sensor.guestbook_party_entries`
  - `custom:guestbook-card` zeigt die letzten Einträge (inkl. Zeichnungs-Lightbox) im Dashboard an.

## Screenshots

### Gäste-Formular & Einträge
![Gäste-Formular und Einträge](docs/screenshots/guest-form.png)

### Fotowand-Dashboard (`/Dashboard`)
![Fotowand-Dashboard](docs/screenshots/dashboard.png)

### Home Assistant Admin-Panel
![Home Assistant Admin-Panel – Zugang und Tabs](docs/screenshots/admin-panel.png)

![Home Assistant Admin-Panel – Theme-Editor](docs/screenshots/admin-theme-editor.png)

![Home Assistant Admin-Panel – Formular-Felder](docs/screenshots/admin-fields.png)

## Installation (HACS / Marketplace)

### Über HACS (empfohlen)
1. Öffne in Home Assistant **HACS**.
2. Klicke oben rechts auf das Menü (**⋮**) → **Benutzerdefinierte Repositories**.
3. Füge als **Repository** `https://github.com/FunnyKillar/ha-guestbook` ein, wähle als **Typ / Kategorie** **Integration** und klicke auf **Hinzufügen**.
4. Suche anschließend in HACS nach **Gästebuch**, öffne den Eintrag und klicke auf **Herunterladen**.
5. Starte **Home Assistant neu**.
6. Gehe zu **Einstellungen → Geräte & Dienste → Integration hinzufügen**, suche nach **Gästebuch** und lege Start-Theme (z. B. `toilet`), Port (`60000–65535`, Standard `60001`), Titel und Untertitel fest. Die anderen beiden Themes starten deaktiviert und können jederzeit im Admin-Panel aktiviert werden.

### Manuelle Installation
Alternativ kannst du den Ordner `custom_components/guestbook` direkt in dein `config/custom_components/`-Verzeichnis kopieren, Home Assistant neu starten und die Integration wie oben beschrieben hinzufügen.

## Datenspeicherung

Alle Konfigurationen und Gästebuch-Einträge werden lokal als SQLite-Datenbanken im Home-Assistant-Konfigurationsverzeichnis unter `config/guestbook/` gespeichert:
- `config/guestbook/toilet.db`
- `config/guestbook/wedding.db`
- `config/guestbook/party.db`

## Endpunkte

### Öffentlicher Gäste-Server (`0.0.0.0:<port>` je aktiviertem Gästebuch)
- `GET /` — Gäste-Webseite (`www/guest/`)
- `GET /Dashboard` (oder `/dashboard`) — Read-only Fotowand-Dashboard
- `GET /api/config` — Aktive Konfiguration (`title`, `subtitle`, `theme`, `tile_era`, `tile_era_on_form`, `moods`, `mood_groups`, `extra_fields`, `custom_theme`)
- `GET /api/entries?limit=50` — Neueste Einträge
- `POST /api/entries` — Neuen Eintrag speichern (`201`)

### Home Assistant Admin-API (authentifiziert)
- `GET /api/guestbook_admin/state` — Zustand aller drei Gästebücher (`guestbooks`)
- `POST /api/guestbook_admin/config` — `theme`, `enabled`, `port`, `title`, `subtitle`, `tile_era`, `tile_era_on_form`, `moods`, `mood_groups`, `extra_fields`, `custom_theme` aktualisieren
- `DELETE /api/guestbook_admin/entries/{theme}/{entry_id}` — Einzelnen Eintrag löschen
- `POST /api/guestbook_admin/reset/{theme}` — Alle Einträge eines Themes löschen
