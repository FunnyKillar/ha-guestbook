# Elektronisches Gästebuch für Home Assistant

Ein schlankes, lokal betriebenes Multi-Gästebuch für Home Assistant (HACS-kompatibel) mit drei unabhängigen Gästebüchern (`toilet`, `wedding`, `party`) — jedes mit eigener Datenbank, eigenem Port im Bereich `60000–65535`, eigenem Aktivierungs-Schalter und Reset-Funktion.

## Features

- **Drei unabhängige Gästebücher (Standard-Ports `60001`–`60003`):**
  - `toilet` (Standard-Port `60001`) — Klo / WC (augenzwinkernd, inkl. Sitzungsdauer & Bewertung)
  - `wedding` (Standard-Port `60002`) — Hochzeit (leger-elegant, inkl. Tischnummer & Wunsch fürs Brautpaar)
  - `party` (Standard-Port `60003`) — Party (bunt & feierlich, inkl. Songwunsch & Drink-Level)
- **Öffentliche Gäste-Webseiten (`0.0.0.0:<port>`):** Ohne Home-Assistant-Login im lokalen WLAN aufrufbar, responsiv für Smartphone, Tablet und Kiosk. Relative API-Aufrufe — funktioniert problemlos mit lokalen DNS-Umschreibungen (Pi-hole, AdGuard, Router).
- **Zeichnen & Emojis:** Optionales HTML5-Canvas-Zeichenpad im 4:3-Format (PNG-Data-URL, max. 200 KB) und Theme-spezifische Mood-Emojis.
- **Home Assistant Admin-Panel:** Direkt in der Seitenleiste (**Gästebuch**), geschützt durch die reguläre HA-Authentifizierung — pro Theme aktivieren/deaktivieren (Einträge bleiben erhalten), Port (`60000–65535`), Titel & Untertitel anpassen, Einträge moderieren/löschen, als JSON exportieren oder ein Gästebuch komplett zurücksetzen.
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

## Installation (HACS)

1. Dieses Repository in HACS als benutzerdefiniertes Repository (Kategorie **Integration**) hinzufügen oder `custom_components/guestbook` in dein `config/custom_components/`-Verzeichnis kopieren.
2. Home Assistant neu starten.
3. Unter **Einstellungen → Geräte & Dienste → Integration hinzufügen** nach **Gästebuch** suchen, Start-Theme (z. B. `toilet`), Port (`60000–65535`, Standard `60001`), Titel und Untertitel festlegen. Die anderen beiden Themes starten deaktiviert und können jederzeit im Admin-Panel aktiviert werden.

## Endpunkte

### Öffentlicher Gäste-Server (`0.0.0.0:<port>` je aktiviertem Gästebuch)
- `GET /` — Gäste-Webseite (`www/guest/`)
- `GET /api/config` — Aktive Konfiguration (`title`, `subtitle`, `theme`)
- `GET /api/entries?limit=50` — Neueste Einträge
- `POST /api/entries` — Neuen Eintrag speichern (`201`)

### Home Assistant Admin-API (authentifiziert)
- `GET /api/guestbook_admin/state` — Zustand aller drei Gästebücher (`guestbooks`)
- `POST /api/guestbook_admin/config` — `theme`, `enabled`, `port`, `title`, `subtitle` aktualisieren
- `DELETE /api/guestbook_admin/entries/{theme}/{entry_id}` — Einzelnen Eintrag löschen
- `POST /api/guestbook_admin/reset/{theme}` — Alle Einträge eines Themes löschen
