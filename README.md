**🇬🇧 English** | [🇩🇪 Deutsch](README_de.md)

# Electronic Guestbook for Home Assistant

A locally hosted multi-guestbook for Home Assistant (HACS-compatible) featuring three independent guestbooks (`toilet`, `wedding`, `party`) — each with its own SQLite database, dedicated port in the `60000–65535` range, enable/disable toggle, and reset function.

## Features

- **Three independent guestbooks (default ports `60001`–`60003`):**
  - `toilet` (default port `60001`) — Bathroom / WC (tongue-in-cheek, including a two-row before/after mood selector, 6 rating rows 1–5, session duration, acoustics, song request & rotating 3D comic mascot)
  - `wedding` (default port `60002`) — Wedding (casual-elegant, including table number & wishes for the couple)
  - `party` (default port `60003`) — Party (colorful & festive, including song request & drink level)
- **Public guest web pages (`0.0.0.0:<port>`):** Accessible on your local Wi-Fi without a Home Assistant login, responsive for smartphones, tablets, and kiosks. Uses relative API calls — works seamlessly with local DNS rewrites (Pi-hole, AdGuard, reverse proxy).
- **Photo Wall Dashboard (`/Dashboard`):** Read-only Polaroid view with auto-refresh (10s) for tablets/TVs/kiosks — in the `toilet` theme with 5 selectable or auto-rotating bathroom tile eras (1980s–2020s), optionally also enabled on the form page (`/`).
- **Drawing & Moods:** Optional 4:3 HTML5 canvas drawing pad (PNG data URL, max 200 KB) and freely configurable moods & custom form fields.
- **Clean Home Assistant Admin Panel (4 Tabs):** Integrated directly into the sidebar (**Gästebuch** / Guestbook), protected by standard Home Assistant authentication:
  - **🔗 Access (`Zugang`):** Enable/disable each guestbook (entries are preserved), copy links to the form & dashboard directly.
  - **📝 Entries (`Einträge`):** Moderate/delete entries, export as JSON, reset all entries, plus a **Print function** (full dashboard or individual Polaroid cards in **A3 / A4 / A5**, **Portrait / Landscape**).
  - **⚙️ Settings (`Einstellungen`):** Configure port (`60000–65535`), title, subtitle, and reorder or edit moods, mood groups, and form fields via drag & drop (`⋮⋮`) or `↑`/`↓` buttons.
  - **🎨 Theme Editor (Wizard):** 3-step editor with quick presets (*Standard*, *Dunkel & Edel*, *Pastell & Sanft*, *Neon Party*), 6 colors, font family (including *Monospace*), border radius, border style, shadow intensity, background/header image upload, tile era, and live preview.
- **Three Sensors & Lovelace Card:**
  - `sensor.guestbook_toilet_entries`
  - `sensor.guestbook_wedding_entries`
  - `sensor.guestbook_party_entries`
  - `custom:guestbook-card` displays the latest entries (including a drawing lightbox) on your Home Assistant dashboard.

## Screenshots

### Guest Form & Entries
![Guest Form and Entries](docs/screenshots/guest-form.png)

### Photo Wall Dashboard (`/Dashboard`)
![Photo Wall Dashboard](docs/screenshots/dashboard.png)

### Home Assistant Admin Panel
![Home Assistant Admin Panel – Access and Tabs](docs/screenshots/admin-panel.png)

![Home Assistant Admin Panel – Theme Editor](docs/screenshots/admin-theme-editor.png)

![Home Assistant Admin Panel – Form Fields](docs/screenshots/admin-fields.png)

## Installation (HACS / Marketplace)

### Via HACS (recommended)
1. Open **HACS** in Home Assistant.
2. Click the top-right menu (**⋮**) → **Custom repositories**.
3. Add `https://github.com/FunnyKillar/ha-guestbook` as **Repository**, select **Integration** as **Category**, and click **Add**.
4. Search for **Gästebuch** in HACS, open the entry, and click **Download**.
5. **Restart Home Assistant**.
6. Go to **Settings → Devices & Services → Add Integration**, search for **Gästebuch**, and set your initial theme (e.g. `toilet`), port (`60000–65535`, default `60001`), title, and subtitle. The other two themes start disabled and can be enabled anytime in the admin panel.

### Manual Installation
Alternatively, copy the `custom_components/guestbook` folder directly into your `config/custom_components/` directory, restart Home Assistant, and add the integration as described above.

## Data Storage

All configurations and guestbook entries are stored locally as SQLite databases inside your Home Assistant configuration directory under `config/guestbook/`:
- `config/guestbook/toilet.db`
- `config/guestbook/wedding.db`
- `config/guestbook/party.db`

## Endpoints

### Public Guest Server (`0.0.0.0:<port>` per enabled guestbook)
- `GET /` — Guest web page (`www/guest/`)
- `GET /Dashboard` (or `/dashboard`) — Read-only Photo Wall Dashboard
- `GET /api/config` — Active configuration (`title`, `subtitle`, `theme`, `tile_era`, `tile_era_on_form`, `moods`, `mood_groups`, `extra_fields`, `custom_theme`)
- `GET /api/entries?limit=50` — Latest entries
- `POST /api/entries` — Save a new entry (`201`)

### Home Assistant Admin API (authenticated)
- `GET /api/guestbook_admin/state` — State of all three guestbooks (`guestbooks`)
- `POST /api/guestbook_admin/config` — Update `theme`, `enabled`, `port`, `title`, `subtitle`, `tile_era`, `tile_era_on_form`, `moods`, `mood_groups`, `extra_fields`, `custom_theme`
- `DELETE /api/guestbook_admin/entries/{theme}/{entry_id}` — Delete a single entry
- `POST /api/guestbook_admin/reset/{theme}` — Delete all entries for a theme
