const THEMES = ['toilet', 'wedding', 'party'];

const THEME_LABELS = {
  toilet: 'Klo',
  wedding: 'Hochzeit',
  party: 'Party',
};

const DEFAULT_PORTS = {
  toilet: 60001,
  wedding: 60002,
  party: 60003,
};

const THEME_COLOR_DEFAULTS = {
  toilet: { bg_color: '#f5efe6', card_color: '#ffffff', accent_color: '#8b5e3c', text_color: '#2b241d', muted_color: '#6b5b4b', border_color: '#e5d9c8' },
  wedding: { bg_color: '#faf7f2', card_color: '#ffffff', accent_color: '#7a8f74', text_color: '#2f2d2a', muted_color: '#6b6760', border_color: '#e7e0d4' },
  party: { bg_color: '#1b1132', card_color: '#291a4a', accent_color: '#ff4d9d', text_color: '#ffffff', muted_color: '#c9b8ea', border_color: '#432d73' },
};

const THEME_PRESETS = {
  default: { label: 'Standard', theme: {} },
  dark: {
    label: 'Dunkel & Edel',
    theme: { bg_color: '#14171f', card_color: '#1e2330', accent_color: '#38bdf8', text_color: '#f1f5f9', muted_color: '#94a3b8', border_color: '#334155', card_radius: 14, shadow_strength: 'strong' },
  },
  pastel: {
    label: 'Pastell & Sanft',
    theme: { bg_color: '#fdf4f5', card_color: '#ffffff', accent_color: '#e879a0', text_color: '#3b2c35', muted_color: '#7c6571', border_color: '#f3d5de', card_radius: 20, card_border_style: 'solid', shadow_strength: 'soft', font_style: 'sans' },
  },
  neon: {
    label: 'Neon Party',
    theme: { bg_color: '#0f0a1e', card_color: '#1a1136', accent_color: '#00f5d4', text_color: '#f8fafc', muted_color: '#a78bfa', border_color: '#7c3aed', card_radius: 12, card_border_style: 'solid', shadow_strength: 'strong', font_style: 'playful' },
  },
};

const FONT_PREVIEW_FAMILIES = {
  default: 'inherit',
  sans: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  serif: 'Georgia, "Times New Roman", serif',
  playful: '"Comic Sans MS", "Trebuchet MS", cursive, sans-serif',
  mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
};

const VALID_DRAWING_PREFIX = 'data:image/png;base64,';
const VALID_THEME_IMAGE_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,/;
const MAX_THEME_IMAGE_CHARS = 1450000;

function createEmptyGuestbooks() {
  return {
    toilet: { config: { title: '', subtitle: '', theme: 'toilet', port: 60001, enabled: true, tile_era: 'all', tile_era_on_form: false, mood_groups: ['Vor dem Kacken', 'Nach dem Kacken'], custom_theme: {} }, entries: [], count: 0 },
    wedding: { config: { title: '', subtitle: '', theme: 'wedding', port: 60002, enabled: false, mood_groups: [], custom_theme: {} }, entries: [], count: 0 },
    party: { config: { title: '', subtitle: '', theme: 'party', port: 60003, enabled: false, mood_groups: [], custom_theme: {} }, entries: [], count: 0 },
  };
}

function formatTimestamp(isoString) {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return String(isoString);
  return date.toLocaleString('de-DE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function isValidDrawing(drawing) {
  return typeof drawing === 'string' && drawing.startsWith(VALID_DRAWING_PREFIX);
}

class GuestbookAdminPanel extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._hass = null;
    this._narrow = false;
    this._loading = false;
    this._saving = false;
    this._error = '';
    this._statusMessage = '';
    this._selectedTheme = 'toilet';
    this._selectedSection = 'access';
    this._guestbooks = createEmptyGuestbooks();
    this._draftMoods = [];
    this._draftExtraFields = [];
    this._draftCustomTheme = {};
    this._draftTileEra = 'all';
    this._draftTileEraOnForm = false;
    this._wizardStep = 1;
    this._dragState = null;
    this._rendered = false;
    this._onKeyDown = (e) => {
      if (e.key === 'Escape') {
        this._closeLightbox();
      }
    };
  }

  set hass(hass) {
    const firstAttach = !this._hass && Boolean(hass);
    this._hass = hass;
    if (!this._rendered) {
      this._renderShell();
    }
    if (firstAttach) {
      this._loadState();
    }
  }

  get hass() {
    return this._hass;
  }

  set narrow(narrow) {
    this._narrow = Boolean(narrow);
    this.toggleAttribute('narrow', this._narrow);
  }

  connectedCallback() {
    if (!this._rendered) {
      this._renderShell();
    }
    window.addEventListener('keydown', this._onKeyDown);
    if (this._hass && !this._loading && !this._hasLoadedOnce) {
      this._loadState();
    }
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._onKeyDown);
  }

  _getCurrentGuestbook() {
    return this._guestbooks[this._selectedTheme] || createEmptyGuestbooks()[this._selectedTheme];
  }

  _applyGuestbooksPayload(payload) {
    const incoming = payload?.guestbooks;
    if (!incoming || typeof incoming !== 'object') return;
    const next = createEmptyGuestbooks();
    for (const theme of THEMES) {
      const gb = incoming[theme];
      if (!gb || typeof gb !== 'object') continue;
      const cfg = gb.config || {};
      const entries = Array.isArray(gb.entries) ? gb.entries : [];
      next[theme] = {
        config: {
          title: cfg.title ?? '',
          subtitle: cfg.subtitle ?? '',
          theme,
          port: Number(cfg.port) || DEFAULT_PORTS[theme],
          enabled: Boolean(cfg.enabled),
          moods: Array.isArray(cfg.moods) ? cfg.moods : [],
          mood_groups: Array.isArray(cfg.mood_groups) ? cfg.mood_groups : [],
          extra_fields: Array.isArray(cfg.extra_fields) ? cfg.extra_fields : [],
          custom_theme: cfg.custom_theme && typeof cfg.custom_theme === 'object' ? { ...cfg.custom_theme } : {},
          ...(theme === 'toilet' ? { tile_era: cfg.tile_era || 'all', tile_era_on_form: Boolean(cfg.tile_era_on_form) } : {}),
        },
        entries,
        count: typeof gb.count === 'number' ? gb.count : entries.length,
      };
    }
    this._guestbooks = next;
  }

  _selectTheme(theme) {
    if (!THEMES.includes(theme) || theme === this._selectedTheme) return;
    this._selectedTheme = theme;
    this._error = '';
    this._statusMessage = '';
    this._renderAll();
  }

  async _loadState() {
    if (!this._hass) return;
    this._loading = true;
    this._error = '';
    this._updateStatus();
    try {
      const data = await this._hass.callApi('GET', 'guestbook_admin/state');
      this._hasLoadedOnce = true;
      this._applyGuestbooksPayload(data);
      this._renderAll();
    } catch (err) {
      this._error = `Fehler beim Laden: ${err?.message || err?.body?.message || 'Unbekannter Fehler'}`;
    } finally {
      this._loading = false;
      this._updateStatus();
    }
  }

  async _toggleEnabled() {
    if (!this._hass || this._saving) return;
    const theme = this._selectedTheme;
    const current = this._getCurrentGuestbook();
    const targetEnabled = !current.config.enabled;

    this._saving = true;
    this._error = '';
    this._statusMessage = '';
    this._updateStatus();

    try {
      const updated = await this._hass.callApi('POST', 'guestbook_admin/config', {
        theme,
        enabled: targetEnabled,
      });
      this._applyGuestbooksPayload(updated);
      this._renderAll();
      this._statusMessage = targetEnabled
        ? `${THEME_LABELS[theme]}-Gästebuch aktiviert.`
        : `${THEME_LABELS[theme]}-Gästebuch deaktiviert (Einträge bleiben erhalten).`;
    } catch (err) {
      this._error = `Statusänderung fehlgeschlagen: ${err?.message || err?.body?.message || 'Unbekannter Fehler'}`;
    } finally {
      this._saving = false;
      this._updateStatus();
    }
  }

  async _saveConfig(event) {
    event.preventDefault();
    if (!this._hass || this._saving) return;

    const root = this.shadowRoot;
    const theme = this._selectedTheme;
    const port = Number.parseInt(root.getElementById('port-input').value, 10);
    const title = root.getElementById('title-input').value.trim();
    const subtitle = root.getElementById('subtitle-input').value.trim();

    if (!Number.isInteger(port) || port < 60000 || port > 65535) {
      this._error = 'Port muss zwischen 60000 und 65535 liegen.';
      this._statusMessage = '';
      this._updateStatus();
      return;
    }

    const moods = [];
    for (const m of this._draftMoods) {
      const emoji = String(m.emoji ?? '').trim();
      const label = String(m.label ?? '').trim();
      if (!emoji || !label) {
        this._error = 'Jede Stimmung benötigt ein Emoji und ein Label.';
        this._statusMessage = '';
        this._updateStatus();
        return;
      }
      moods.push({ emoji, label });
    }
    if (moods.length === 0) {
      this._error = 'Mindestens eine Stimmung ist erforderlich.';
      this._statusMessage = '';
      this._updateStatus();
      return;
    }

    const extraFields = [];
    for (let i = 0; i < this._draftExtraFields.length; i += 1) {
      const f = this._draftExtraFields[i];
      const label = String(f.label ?? '').trim();
      if (!label) {
        this._error = 'Jedes Formular-Feld benötigt eine Frage / ein Label.';
        this._statusMessage = '';
        this._updateStatus();
        return;
      }
      const type = f.type === 'select' ? 'select' : (f.type === 'rating' ? 'rating' : 'text');
      const key = String(f.key ?? '').trim() || label;
      const options = type === 'select'
        ? String(f.optionsText ?? '').split('\n').map((s) => s.trim()).filter(Boolean)
        : (type === 'rating' ? ['1', '2', '3', '4', '5'] : []);
      if (type === 'select' && options.length === 0) {
        this._error = `Dropdown-Feld "${label}" benötigt mindestens eine Option.`;
        this._statusMessage = '';
        this._updateStatus();
        return;
      }
      extraFields.push({
        key,
        label,
        type,
        placeholder: type === 'text' ? String(f.placeholder ?? '').trim() : '',
        options,
        maxLength: Number(f.maxLength) > 0 ? Number(f.maxLength) : (type === 'rating' ? 10 : 80),
      });
    }

    this._saving = true;
    this._error = '';
    this._statusMessage = '';
    this._updateStatus();

    try {
      const g1 = (root.getElementById('mood-group-1')?.value ?? '').trim();
      const g2 = (root.getElementById('mood-group-2')?.value ?? '').trim();
      const payload = {
        theme,
        port,
        title,
        subtitle,
        moods,
        mood_groups: [g1, g2].filter(Boolean),
        extra_fields: extraFields,
      };
      const updated = await this._hass.callApi('POST', 'guestbook_admin/config', payload);
      this._applyGuestbooksPayload(updated);
      this._renderAll();
      this._statusMessage = 'Einstellungen gespeichert.';
    } catch (err) {
      this._error = `Speichern fehlgeschlagen: ${err?.message || err?.body?.message || 'Unbekannter Fehler'}`;
    } finally {
      this._saving = false;
      this._updateStatus();
    }
  }

  async _deleteEntry(entry) {
    if (!this._hass || !entry?.id) return;
    const theme = this._selectedTheme;
    const author = entry.author || 'Unbekannt';
    if (!window.confirm(`Eintrag von "${author}" wirklich löschen?`)) {
      return;
    }

    this._error = '';
    this._statusMessage = '';
    this._updateStatus();

    try {
      await this._hass.callApi(
        'DELETE',
        `guestbook_admin/entries/${encodeURIComponent(theme)}/${encodeURIComponent(entry.id)}`
      );
      const gb = this._getCurrentGuestbook();
      gb.entries = gb.entries.filter((item) => item.id !== entry.id);
      gb.count = gb.entries.length;
      this._renderAll();
      this._statusMessage = 'Eintrag gelöscht.';
    } catch (err) {
      this._error = `Löschen fehlgeschlagen: ${err?.message || err?.body?.message || 'Unbekannter Fehler'}`;
    } finally {
      this._updateStatus();
    }
  }

  async _resetGuestbook() {
    if (!this._hass || this._saving) return;
    const theme = this._selectedTheme;
    const label = THEME_LABELS[theme] || theme;
    if (!window.confirm(`Alle Einträge im Gästebuch "${label}" unwiderruflich löschen?`)) {
      return;
    }

    this._saving = true;
    this._error = '';
    this._statusMessage = '';
    this._updateStatus();

    try {
      await this._hass.callApi('POST', `guestbook_admin/reset/${encodeURIComponent(theme)}`);
      const gb = this._getCurrentGuestbook();
      gb.entries = [];
      gb.count = 0;
      this._renderAll();
      this._statusMessage = `Gästebuch "${label}" zurückgesetzt.`;
    } catch (err) {
      this._error = `Zurücksetzen fehlgeschlagen: ${err?.message || err?.body?.message || 'Unbekannter Fehler'}`;
    } finally {
      this._saving = false;
      this._updateStatus();
    }
  }

  _exportJson() {
    const gb = this._getCurrentGuestbook();
    const payload = JSON.stringify(
      {
        exported_at: new Date().toISOString(),
        theme: this._selectedTheme,
        config: gb.config,
        entries: gb.entries,
      },
      null,
      2
    );
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `guestbook-${this._selectedTheme}-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  _copyUrl(path = '', message = 'Gäste-URL kopiert.') {
    const url = this._getGuestUrl(path);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(url).then(() => {
        this._statusMessage = message;
        this._updateStatus();
      }).catch(() => {});
    }
  }

  _getGuestUrl(path = '') {
    const host = window.location.hostname || 'homeassistant.local';
    const port = this._getCurrentGuestbook().config.port || DEFAULT_PORTS[this._selectedTheme];
    return `http://${host}:${port}${path}`;
  }

  _selectSection(section) {
    if (!['access', 'entries', 'settings', 'design'].includes(section)) return;
    if (section === this._selectedSection) return;
    this._selectedSection = section;
    this._renderSectionTabs();
  }

  _renderSectionTabs() {
    const root = this.shadowRoot;
    const gb = this._getCurrentGuestbook();
    const entriesCount = gb.count ?? gb.entries.length;
    const countEl = root.getElementById('tab-entries-count');
    if (countEl) {
      countEl.textContent = String(entriesCount);
    }

    root.querySelectorAll('.sub-tab-btn').forEach((btn) => {
      const isActive = btn.dataset.section === this._selectedSection;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
    });

    root.querySelectorAll('section[data-section-tab]').forEach((sec) => {
      sec.hidden = sec.dataset.sectionTab !== this._selectedSection;
    });
  }

  _renderAll() {
    this._renderTabs();
    this._renderSectionTabs();
    this._renderGuestAccess();
    this._syncForm();
    this._renderEntries();
  }

  _renderTabs() {
    const tabsEl = this.shadowRoot.getElementById('theme-tabs');
    if (!tabsEl) return;
    tabsEl.textContent = '';

    for (const theme of THEMES) {
      const gb = this._guestbooks[theme];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `tab-btn${theme === this._selectedTheme ? ' active' : ''}`;
      btn.addEventListener('click', () => this._selectTheme(theme));

      const name = document.createElement('span');
      name.textContent = THEME_LABELS[theme];
      btn.appendChild(name);

      const statusBadge = document.createElement('span');
      statusBadge.className = `tab-status ${gb.config.enabled ? 'on' : 'off'}`;
      statusBadge.textContent = gb.config.enabled ? 'Aktiv' : 'Aus';
      btn.appendChild(statusBadge);

      const countBadge = document.createElement('span');
      countBadge.className = 'tab-count';
      countBadge.textContent = String(gb.count ?? gb.entries.length);
      btn.appendChild(countBadge);

      tabsEl.appendChild(btn);
    }
  }

  _renderGuestAccess() {
    const root = this.shadowRoot;
    const gb = this._getCurrentGuestbook();
    const enabled = Boolean(gb.config.enabled);

    const toggleBtn = root.getElementById('toggle-enabled-btn');
    const stateLabel = root.getElementById('enabled-state-pill');
    const urlSection = root.getElementById('url-box-wrap');
    const disabledHint = root.getElementById('disabled-hint');
    const urlLink = root.getElementById('guest-url-link');
    const dashboardUrlLink = root.getElementById('dashboard-url-link');

    if (stateLabel) {
      stateLabel.className = `status-pill ${enabled ? 'on' : 'off'}`;
      stateLabel.textContent = enabled ? 'Aktiviert' : 'Deaktiviert';
    }
    if (toggleBtn) {
      toggleBtn.textContent = enabled ? 'Deaktivieren' : 'Aktivieren';
      toggleBtn.className = `btn ${enabled ? 'btn-warning' : 'btn-primary'}`;
    }
    if (urlSection) {
      urlSection.hidden = !enabled;
    }
    if (disabledHint) {
      disabledHint.hidden = enabled;
    }
    if (enabled) {
      if (urlLink) {
        const url = this._getGuestUrl();
        urlLink.href = url;
        urlLink.textContent = url;
      }
      if (dashboardUrlLink) {
        const dashboardUrl = this._getGuestUrl('/Dashboard');
        dashboardUrlLink.href = dashboardUrl;
        dashboardUrlLink.textContent = dashboardUrl;
      }
    }
  }

  _syncForm() {
    const root = this.shadowRoot;
    const gb = this._getCurrentGuestbook();
    const portEl = root.getElementById('port-input');
    const titleEl = root.getElementById('title-input');
    const subtitleEl = root.getElementById('subtitle-input');
    if (portEl) portEl.value = String(gb.config.port || DEFAULT_PORTS[this._selectedTheme]);
    if (titleEl) titleEl.value = gb.config.title || '';
    if (subtitleEl) subtitleEl.value = gb.config.subtitle || '';

    const moodGroup1El = root.getElementById('mood-group-1');
    const moodGroup2El = root.getElementById('mood-group-2');
    if (moodGroup1El) moodGroup1El.value = Array.isArray(gb.config.mood_groups) ? (gb.config.mood_groups[0] || '') : '';
    if (moodGroup2El) moodGroup2El.value = Array.isArray(gb.config.mood_groups) ? (gb.config.mood_groups[1] || '') : '';

    this._draftMoods = (Array.isArray(gb.config.moods) ? gb.config.moods : []).map((m) => ({
      emoji: m?.emoji ?? '',
      label: m?.label ?? '',
    }));
    this._draftExtraFields = (Array.isArray(gb.config.extra_fields) ? gb.config.extra_fields : []).map((f) => ({
      key: f?.key ?? '',
      label: f?.label ?? '',
      type: f?.type === 'select' ? 'select' : (f?.type === 'rating' ? 'rating' : 'text'),
      placeholder: f?.placeholder ?? '',
      optionsText: Array.isArray(f?.options) ? f.options.join('\n') : '',
      maxLength: Number(f?.maxLength) > 0 ? Number(f.maxLength) : 80,
    }));
    this._renderMoodsEditor();
    this._renderExtraFieldsEditor();

    this._draftCustomTheme = gb.config.custom_theme && typeof gb.config.custom_theme === 'object'
      ? { ...gb.config.custom_theme }
      : {};
    this._draftTileEra = this._selectedTheme === 'toilet' ? (gb.config.tile_era || 'all') : 'all';
    this._draftTileEraOnForm = this._selectedTheme === 'toilet' ? Boolean(gb.config.tile_era_on_form) : false;
    this._renderThemeWizard();
  }

  _buildCustomThemePayload() {
    const out = {};
    for (const key of ['bg_color', 'card_color', 'accent_color', 'text_color', 'muted_color', 'border_color']) {
      if (typeof this._draftCustomTheme[key] === 'string' && /^#[0-9a-fA-F]{6}$/.test(this._draftCustomTheme[key])) {
        out[key] = this._draftCustomTheme[key];
      }
    }
    if (['default', 'sans', 'serif', 'playful', 'mono'].includes(this._draftCustomTheme.font_style) && this._draftCustomTheme.font_style !== 'default') {
      out.font_style = this._draftCustomTheme.font_style;
    }
    if (this._draftCustomTheme.card_radius !== undefined && this._draftCustomTheme.card_radius !== null) {
      const r = Math.round(Number(this._draftCustomTheme.card_radius));
      if (Number.isFinite(r) && r >= 0 && r <= 32) {
        out.card_radius = r;
      }
    }
    if (['solid', 'dashed', 'none'].includes(this._draftCustomTheme.card_border_style)) {
      out.card_border_style = this._draftCustomTheme.card_border_style;
    }
    if (['none', 'soft', 'strong'].includes(this._draftCustomTheme.shadow_strength)) {
      out.shadow_strength = this._draftCustomTheme.shadow_strength;
    }
    if (['cover', 'contain', 'repeat'].includes(this._draftCustomTheme.bg_image_fit) && this._draftCustomTheme.bg_image_fit !== 'cover') {
      out.bg_image_fit = this._draftCustomTheme.bg_image_fit;
    }
    if (this._draftCustomTheme.bg_opacity !== undefined && this._draftCustomTheme.bg_opacity !== null) {
      const op = Number(this._draftCustomTheme.bg_opacity);
      if (Number.isFinite(op) && op >= 0.5 && op <= 1.0) {
        out.bg_opacity = Math.round(op * 100) / 100;
      }
    }
    for (const imgKey of ['bg_image', 'header_image']) {
      const val = this._draftCustomTheme[imgKey];
      if (typeof val === 'string' && VALID_THEME_IMAGE_RE.test(val) && val.length <= MAX_THEME_IMAGE_CHARS) {
        out[imgKey] = val;
      }
    }
    return out;
  }

  async _saveCustomTheme(resetToDefault = false) {
    if (!this._hass || this._saving) return;
    const theme = this._selectedTheme;
    const customTheme = resetToDefault ? {} : this._buildCustomThemePayload();

    this._saving = true;
    this._error = '';
    this._statusMessage = '';
    this._updateStatus();

    try {
      const payload = {
        theme,
        custom_theme: customTheme,
      };
      if (theme === 'toilet') {
        payload.tile_era = resetToDefault ? 'all' : (this._draftTileEra || 'all');
        payload.tile_era_on_form = resetToDefault ? false : Boolean(this._draftTileEraOnForm);
      }
      const updated = await this._hass.callApi('POST', 'guestbook_admin/config', payload);
      this._applyGuestbooksPayload(updated);
      this._draftCustomTheme = resetToDefault ? {} : { ...customTheme };
      if (theme === 'toilet') {
        this._draftTileEra = resetToDefault ? 'all' : (this._draftTileEra || 'all');
        this._draftTileEraOnForm = resetToDefault ? false : Boolean(this._draftTileEraOnForm);
      }
      this._renderThemeWizard();
      this._statusMessage = resetToDefault
        ? 'Standard-Theme wiederhergestellt.'
        : 'Eigenes Theme gespeichert.';
    } catch (err) {
      this._error = `Theme-Speicherung fehlgeschlagen: ${err?.message || err?.body?.message || 'Unbekannter Fehler'}`;
    } finally {
      this._saving = false;
      this._updateStatus();
    }
  }

  _readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Datei konnte nicht gelesen werden.'));
      reader.readAsDataURL(file);
    });
  }

  _loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Bild konnte nicht geladen werden.'));
      img.src = src;
    });
  }

  async _processThemeImage(file, maxDim) {
    const rawUrl = await this._readFileAsDataUrl(file);
    if (!VALID_THEME_IMAGE_RE.test(rawUrl)) {
      throw new Error('Ungültiges Bildformat (erlaubt: PNG, JPEG, WebP, SVG).');
    }
    if (file.type === 'image/svg+xml') {
      if (rawUrl.length > MAX_THEME_IMAGE_CHARS) {
        throw new Error('SVG-Datei ist zu groß (max. 1,5 MB).');
      }
      return rawUrl;
    }

    const img = await this._loadImage(rawUrl);
    if (rawUrl.length <= 900000 && img.width <= maxDim && img.height <= maxDim) {
      return rawUrl;
    }

    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, width, height);

    for (const mime of ['image/webp', 'image/jpeg']) {
      for (const quality of [0.85, 0.72, 0.58]) {
        const compressed = canvas.toDataURL(mime, quality);
        if (VALID_THEME_IMAGE_RE.test(compressed) && compressed.length <= MAX_THEME_IMAGE_CHARS) {
          return compressed;
        }
      }
    }
    throw new Error('Bild konnte nicht unter 1,5 MB komprimiert werden.');
  }

  async _handleThemeImageUpload(key, fileInput, maxDim) {
    const file = fileInput.files?.[0];
    if (!file) return;
    this._error = '';
    this._statusMessage = '';
    this._updateStatus();
    try {
      const dataUrl = await this._processThemeImage(file, maxDim);
      this._draftCustomTheme[key] = dataUrl;
      this._renderThemeWizard();
    } catch (err) {
      this._error = err?.message || 'Bild-Upload fehlgeschlagen.';
      this._updateStatus();
    } finally {
      fileInput.value = '';
    }
  }

  _setWizardStep(step) {
    if (step < 1 || step > 3) return;
    this._wizardStep = step;
    this._renderThemeWizard();
  }

  _renderThemeWizard() {
    const root = this.shadowRoot;
    const step = this._wizardStep;
    const theme = this._selectedTheme;
    const defaults = THEME_COLOR_DEFAULTS[theme] || THEME_COLOR_DEFAULTS.toilet;

    root.querySelectorAll('.wizard-step-pill').forEach((pill) => {
      const pillStep = Number(pill.dataset.step);
      pill.classList.toggle('active', pillStep === step);
    });

    for (let s = 1; s <= 3; s += 1) {
      const pane = root.getElementById(`wizard-step-${s}`);
      if (pane) pane.hidden = s !== step;
    }

    const prevBtn = root.getElementById('wizard-prev-btn');
    const nextBtn = root.getElementById('wizard-next-btn');
    if (prevBtn) prevBtn.disabled = step === 1;
    if (nextBtn) nextBtn.hidden = step === 3;

    // Step 1: Colors, Typography & Card Style
    for (const key of ['bg_color', 'card_color', 'accent_color', 'text_color', 'muted_color', 'border_color']) {
      const picker = root.getElementById(`ct-${key}`);
      const badge = root.getElementById(`ct-${key}-val`);
      const val = this._draftCustomTheme[key];
      if (picker) picker.value = val || defaults[key];
      if (badge) badge.textContent = val || 'Standard';
    }
    const fontEl = root.getElementById('ct-font_style');
    if (fontEl) fontEl.value = this._draftCustomTheme.font_style || 'default';

    const radiusSlider = root.getElementById('ct-card_radius');
    const radiusVal = root.getElementById('ct-card_radius-val');
    const radius = this._draftCustomTheme.card_radius !== undefined ? Number(this._draftCustomTheme.card_radius) : 16;
    if (radiusSlider) radiusSlider.value = String(radius);
    if (radiusVal) radiusVal.textContent = this._draftCustomTheme.card_radius !== undefined ? `${radius}px` : 'Standard';

    const borderStyleEl = root.getElementById('ct-card_border_style');
    if (borderStyleEl) borderStyleEl.value = this._draftCustomTheme.card_border_style || 'default';

    const shadowEl = root.getElementById('ct-shadow_strength');
    if (shadowEl) shadowEl.value = this._draftCustomTheme.shadow_strength || 'default';

    // Step 2: Tile Era (toilet), Images & Opacity
    const tileEraField = root.getElementById('tile-era-field');
    const tileEraEl = root.getElementById('tile-era-select');
    const tileEraFormEl = root.getElementById('ct-tile_era_on_form');
    if (tileEraField) tileEraField.hidden = theme !== 'toilet';
    if (tileEraEl && theme === 'toilet') tileEraEl.value = this._draftTileEra || 'all';
    if (tileEraFormEl && theme === 'toilet') tileEraFormEl.checked = Boolean(this._draftTileEraOnForm);

    const bgFitEl = root.getElementById('ct-bg_image_fit');
    if (bgFitEl) bgFitEl.value = this._draftCustomTheme.bg_image_fit || 'cover';

    for (const imgKey of ['bg_image', 'header_image']) {
      const preview = root.getElementById(`ct-${imgKey}-preview`);
      const removeBtn = root.getElementById(`ct-${imgKey}-remove`);
      const val = this._draftCustomTheme[imgKey];
      const valid = typeof val === 'string' && VALID_THEME_IMAGE_RE.test(val);
      if (preview) {
        if (valid) {
          preview.src = val;
          preview.hidden = false;
        } else {
          preview.removeAttribute('src');
          preview.hidden = true;
        }
      }
      if (removeBtn) removeBtn.hidden = !valid;
    }

    const opacitySlider = root.getElementById('ct-bg_opacity');
    const opacityVal = root.getElementById('ct-bg_opacity-val');
    const op = this._draftCustomTheme.bg_opacity !== undefined ? Number(this._draftCustomTheme.bg_opacity) : 0.95;
    if (opacitySlider) opacitySlider.value = String(op);
    if (opacityVal) opacityVal.textContent = `${Math.round(op * 100)}%`;

    // Step 3: Live Preview
    const previewBox = root.getElementById('wizard-preview-box');
    const previewCard = root.getElementById('wizard-preview-card');
    const previewHeaderImg = root.getElementById('wizard-preview-header-img');
    const previewTitle = root.getElementById('wizard-preview-title');
    const previewSubtitle = root.getElementById('wizard-preview-subtitle');
    const previewBtn = root.getElementById('wizard-preview-btn');
    if (previewBox && previewCard) {
      const bg = this._draftCustomTheme.bg_color || defaults.bg_color;
      const cardBg = this._draftCustomTheme.card_color || defaults.card_color;
      const accent = this._draftCustomTheme.accent_color || defaults.accent_color;
      const text = this._draftCustomTheme.text_color || defaults.text_color;
      const muted = this._draftCustomTheme.muted_color || defaults.muted_color;
      const borderCol = this._draftCustomTheme.border_color || defaults.border_color;
      const font = FONT_PREVIEW_FAMILIES[this._draftCustomTheme.font_style || 'default'] || 'inherit';
      const bgFit = this._draftCustomTheme.bg_image_fit || 'cover';

      previewBox.style.backgroundColor = bg;
      previewBox.style.color = text;
      previewBox.style.fontFamily = font;
      if (typeof this._draftCustomTheme.bg_image === 'string' && VALID_THEME_IMAGE_RE.test(this._draftCustomTheme.bg_image)) {
        previewBox.style.backgroundImage = `url("${this._draftCustomTheme.bg_image}")`;
        previewBox.style.backgroundSize = bgFit === 'repeat' ? 'auto' : bgFit;
        previewBox.style.backgroundRepeat = bgFit === 'repeat' ? 'repeat' : 'no-repeat';
        previewBox.style.backgroundPosition = 'center';
      } else {
        previewBox.style.backgroundImage = 'none';
      }

      previewCard.style.backgroundColor = cardBg;
      previewCard.style.opacity = String(op);
      previewCard.style.color = text;
      previewCard.style.borderRadius = `${radius}px`;
      const bStyle = this._draftCustomTheme.card_border_style || 'solid';
      previewCard.style.border = bStyle === 'none' ? '1px solid transparent' : `1.5px ${bStyle === 'default' ? 'solid' : bStyle} ${borderCol}`;
      const shadowMap = { none: 'none', soft: '0 4px 14px rgba(0,0,0,0.08)', strong: '0 16px 36px rgba(0,0,0,0.28)' };
      previewCard.style.boxShadow = shadowMap[this._draftCustomTheme.shadow_strength] || '0 4px 14px rgba(0,0,0,0.12)';

      if (previewHeaderImg) {
        if (typeof this._draftCustomTheme.header_image === 'string' && VALID_THEME_IMAGE_RE.test(this._draftCustomTheme.header_image)) {
          previewHeaderImg.src = this._draftCustomTheme.header_image;
          previewHeaderImg.hidden = false;
        } else {
          previewHeaderImg.removeAttribute('src');
          previewHeaderImg.hidden = true;
        }
      }
      if (previewTitle) {
        previewTitle.textContent = this._getCurrentGuestbook().config.title || `${THEME_LABELS[theme]}-Gästebuch`;
      }
      if (previewSubtitle) {
        previewSubtitle.style.color = muted;
      }
      if (previewBtn) {
        previewBtn.style.backgroundColor = accent;
        previewBtn.style.color = '#ffffff';
      }
    }
  }

  _moveListItem(list, fromIndex, toIndex) {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= list.length ||
      toIndex >= list.length
    ) {
      return;
    }
    const [moved] = list.splice(fromIndex, 1);
    list.splice(toIndex, 0, moved);
  }

  _createDragHandle() {
    const handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.textContent = '⋮⋮';
    handle.title = 'Ziehen zum Sortieren';
    handle.setAttribute('aria-label', 'Ziehen zum Sortieren');
    return handle;
  }

  _createMoveControls(list, index, renderFn) {
    const wrap = document.createElement('div');
    wrap.className = 'move-controls';

    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'btn btn-move';
    upBtn.textContent = '↑';
    upBtn.title = 'Nach oben';
    upBtn.setAttribute('aria-label', 'Nach oben verschieben');
    upBtn.disabled = index === 0;
    upBtn.addEventListener('click', () => {
      this._moveListItem(list, index, index - 1);
      renderFn();
    });

    const downBtn = document.createElement('button');
    downBtn.type = 'button';
    downBtn.className = 'btn btn-move';
    downBtn.textContent = '↓';
    downBtn.title = 'Nach unten';
    downBtn.setAttribute('aria-label', 'Nach unten verschieben');
    downBtn.disabled = index === list.length - 1;
    downBtn.addEventListener('click', () => {
      this._moveListItem(list, index, index + 1);
      renderFn();
    });

    wrap.appendChild(upBtn);
    wrap.appendChild(downBtn);
    return wrap;
  }

  _wireDragAndDrop(itemEl, handleEl, list, index, renderFn, dragKey) {
    itemEl.draggable = false;
    handleEl.addEventListener('mousedown', () => {
      itemEl.draggable = true;
    });
    handleEl.addEventListener('mouseup', () => {
      itemEl.draggable = false;
    });
    itemEl.addEventListener('dragstart', (e) => {
      this._dragState = { key: dragKey, index };
      itemEl.classList.add('dragging');
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(index));
      }
    });
    itemEl.addEventListener('dragover', (e) => {
      if (!this._dragState || this._dragState.key !== dragKey || this._dragState.index === index) {
        return;
      }
      e.preventDefault();
      if (e.dataTransfer) {
        e.dataTransfer.dropEffect = 'move';
      }
      itemEl.classList.add('drag-over');
    });
    itemEl.addEventListener('dragleave', () => {
      itemEl.classList.remove('drag-over');
    });
    itemEl.addEventListener('drop', (e) => {
      e.preventDefault();
      itemEl.classList.remove('drag-over');
      if (!this._dragState || this._dragState.key !== dragKey) return;
      const fromIndex = this._dragState.index;
      this._dragState = null;
      if (fromIndex !== index) {
        this._moveListItem(list, fromIndex, index);
        renderFn();
      }
    });
    itemEl.addEventListener('dragend', () => {
      itemEl.draggable = false;
      itemEl.classList.remove('dragging');
      itemEl.classList.remove('drag-over');
      this._dragState = null;
    });
  }

  _renderMoodsEditor() {
    const container = this.shadowRoot.getElementById('moods-editor-list');
    if (!container) return;
    container.textContent = '';

    const rerender = () => this._renderMoodsEditor();

    this._draftMoods.forEach((mood, index) => {
      const row = document.createElement('div');
      row.className = 'editor-row';

      const handle = this._createDragHandle();
      this._wireDragAndDrop(row, handle, this._draftMoods, index, rerender, 'moods');

      const emojiInput = document.createElement('input');
      emojiInput.type = 'text';
      emojiInput.className = 'emoji-input';
      emojiInput.maxLength = 16;
      emojiInput.placeholder = '😊';
      emojiInput.value = mood.emoji;
      emojiInput.setAttribute('aria-label', 'Emoji');
      emojiInput.addEventListener('input', (e) => {
        this._draftMoods[index].emoji = e.target.value;
      });

      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.placeholder = 'Label (z. B. Super!)';
      labelInput.maxLength = 40;
      labelInput.value = mood.label;
      labelInput.setAttribute('aria-label', 'Stimmungs-Label');
      labelInput.addEventListener('input', (e) => {
        this._draftMoods[index].label = e.target.value;
      });

      const moveControls = this._createMoveControls(this._draftMoods, index, rerender);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger';
      delBtn.textContent = 'Entfernen';
      delBtn.addEventListener('click', () => {
        this._draftMoods.splice(index, 1);
        rerender();
      });

      row.appendChild(handle);
      row.appendChild(emojiInput);
      row.appendChild(labelInput);
      row.appendChild(moveControls);
      row.appendChild(delBtn);
      container.appendChild(row);
    });
  }

  _renderExtraFieldsEditor() {
    const container = this.shadowRoot.getElementById('fields-editor-list');
    if (!container) return;
    container.textContent = '';

    const rerender = () => this._renderExtraFieldsEditor();

    this._draftExtraFields.forEach((field, index) => {
      const block = document.createElement('div');
      block.className = 'field-block';

      const handle = this._createDragHandle();
      this._wireDragAndDrop(block, handle, this._draftExtraFields, index, rerender, 'extra_fields');

      const topRow = document.createElement('div');
      topRow.className = 'field-block-top';

      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.placeholder = 'Frage / Label (z. B. Songwunsch)';
      labelInput.maxLength = 80;
      labelInput.value = field.label;
      labelInput.setAttribute('aria-label', 'Frage oder Label');
      labelInput.addEventListener('input', (e) => {
        this._draftExtraFields[index].label = e.target.value;
      });

      const typeSelect = document.createElement('select');
      typeSelect.setAttribute('aria-label', 'Feldtyp');
      const optText = document.createElement('option');
      optText.value = 'text';
      optText.textContent = 'Textzeile';
      const optSelect = document.createElement('option');
      optSelect.value = 'select';
      optSelect.textContent = 'Dropdown';
      const optRating = document.createElement('option');
      optRating.value = 'rating';
      optRating.textContent = 'Bewertung (1–5)';
      typeSelect.appendChild(optText);
      typeSelect.appendChild(optSelect);
      typeSelect.appendChild(optRating);
      typeSelect.value = field.type === 'select' ? 'select' : (field.type === 'rating' ? 'rating' : 'text');
      typeSelect.addEventListener('change', (e) => {
        this._draftExtraFields[index].type = e.target.value;
        rerender();
      });

      const moveControls = this._createMoveControls(this._draftExtraFields, index, rerender);

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-danger';
      delBtn.textContent = 'Entfernen';
      delBtn.addEventListener('click', () => {
        this._draftExtraFields.splice(index, 1);
        rerender();
      });

      topRow.appendChild(handle);
      topRow.appendChild(labelInput);
      topRow.appendChild(typeSelect);
      topRow.appendChild(moveControls);
      topRow.appendChild(delBtn);
      block.appendChild(topRow);

      if (field.type === 'select') {
        const optionsArea = document.createElement('textarea');
        optionsArea.rows = 3;
        optionsArea.placeholder = 'Optionen (eine Option pro Zeile)';
        optionsArea.value = field.optionsText || '';
        optionsArea.setAttribute('aria-label', 'Dropdown-Optionen');
        optionsArea.addEventListener('input', (e) => {
          this._draftExtraFields[index].optionsText = e.target.value;
        });
        block.appendChild(optionsArea);
      } else if (field.type !== 'rating') {
        const placeholderInput = document.createElement('input');
        placeholderInput.type = 'text';
        placeholderInput.placeholder = 'Platzhaltertext (optional)';
        placeholderInput.maxLength = 100;
        placeholderInput.value = field.placeholder || '';
        placeholderInput.setAttribute('aria-label', 'Platzhaltertext');
        placeholderInput.addEventListener('input', (e) => {
          this._draftExtraFields[index].placeholder = e.target.value;
        });
        block.appendChild(placeholderInput);
      }

      container.appendChild(block);
    });
  }

  _updateStatus() {
    const root = this.shadowRoot;
    const banner = root.getElementById('status-banner');
    const saveBtn = root.getElementById('save-btn');
    const refreshBtn = root.getElementById('refresh-btn');
    const toggleBtn = root.getElementById('toggle-enabled-btn');
    const resetBtn = root.getElementById('reset-btn');
    const gb = this._getCurrentGuestbook();

    if (saveBtn) {
      saveBtn.disabled = this._saving || this._loading;
      saveBtn.textContent = this._saving ? 'Speichere...' : 'Einstellungen speichern';
    }
    if (refreshBtn) {
      refreshBtn.disabled = this._loading;
    }
    if (toggleBtn) {
      toggleBtn.disabled = this._saving || this._loading;
    }
    if (resetBtn) {
      resetBtn.disabled = this._saving || this._loading || gb.entries.length === 0;
    }
    if (!banner) return;

    if (this._error) {
      banner.className = 'banner error';
      banner.textContent = this._error;
      banner.hidden = false;
    } else if (this._statusMessage) {
      banner.className = 'banner success';
      banner.textContent = this._statusMessage;
      banner.hidden = false;
    } else if (this._loading) {
      banner.className = 'banner info';
      banner.textContent = 'Lade Gästebuch-Daten...';
      banner.hidden = false;
    } else {
      banner.hidden = true;
      banner.textContent = '';
    }
  }

  _renderEntries() {
    const root = this.shadowRoot;
    const list = root.getElementById('entries-list');
    const countBadge = root.getElementById('entries-count');
    const resetBtn = root.getElementById('reset-btn');
    if (!list) return;

    const gb = this._getCurrentGuestbook();
    const entries = gb.entries;
    if (countBadge) {
      countBadge.textContent = `${entries.length}`;
    }
    if (resetBtn) {
      resetBtn.disabled = this._saving || this._loading || entries.length === 0;
    }

    list.textContent = '';

    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty-state';
      empty.textContent = 'Noch keine Gästebuch-Einträge in diesem Design vorhanden.';
      list.appendChild(empty);
      return;
    }

    for (const entry of entries) {
      const item = document.createElement('article');
      item.className = 'entry-item';

      const header = document.createElement('div');
      header.className = 'entry-header';

      const meta = document.createElement('div');
      meta.className = 'entry-meta';

      if (entry.mood) {
        const mood = document.createElement('span');
        mood.className = 'entry-mood';
        mood.textContent = entry.mood;
        meta.appendChild(mood);
      }

      const author = document.createElement('strong');
      author.className = 'entry-author';
      author.textContent = entry.author || 'Anonym';
      meta.appendChild(author);

      const time = document.createElement('span');
      time.className = 'entry-time';
      time.textContent = formatTimestamp(entry.created_at);
      meta.appendChild(time);

      const cardActions = document.createElement('div');
      cardActions.className = 'actions';

      const printBtn = document.createElement('button');
      printBtn.type = 'button';
      printBtn.className = 'btn';
      printBtn.textContent = '🖨️ Drucken';
      printBtn.addEventListener('click', () => this._printEntries([entry], true));

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn-danger';
      deleteBtn.textContent = 'Löschen';
      deleteBtn.addEventListener('click', () => this._deleteEntry(entry));

      cardActions.appendChild(printBtn);
      cardActions.appendChild(deleteBtn);
      header.appendChild(meta);
      header.appendChild(cardActions);
      item.appendChild(header);

      const message = document.createElement('p');
      message.className = 'entry-message';
      message.textContent = entry.message || '';
      item.appendChild(message);

      if (entry.extra && typeof entry.extra === 'object') {
        const extraKeys = Object.keys(entry.extra).filter(
          (k) => entry.extra[k] !== null && entry.extra[k] !== undefined && String(entry.extra[k]).trim() !== ''
        );
        if (extraKeys.length > 0) {
          const extrasWrap = document.createElement('div');
          extrasWrap.className = 'entry-extras';
          for (const key of extraKeys) {
            const tag = document.createElement('span');
            tag.className = 'pill';
            tag.textContent = `${key}: ${entry.extra[key]}`;
            extrasWrap.appendChild(tag);
          }
          item.appendChild(extrasWrap);
        }
      }

      if (isValidDrawing(entry.drawing)) {
        const drawingWrap = document.createElement('div');
        drawingWrap.className = 'entry-drawing-wrap';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'drawing-btn';
        btn.title = 'Zeichnung vergrößern';
        const img = document.createElement('img');
        img.className = 'entry-drawing';
        img.alt = `Zeichnung von ${entry.author || 'Gast'}`;
        img.src = entry.drawing;
        btn.appendChild(img);
        btn.addEventListener('click', () => this._openLightbox(entry.drawing, entry.author));
        drawingWrap.appendChild(btn);
        item.appendChild(drawingWrap);
      }

      list.appendChild(item);
    }
  }

  _printEntries(entriesToPrint, singleMode = false) {
    const items = Array.isArray(entriesToPrint) ? entriesToPrint : [];
    if (items.length === 0) {
      this._error = 'Keine Einträge zum Drucken vorhanden.';
      this._updateStatus();
      return;
    }

    const root = this.shadowRoot;
    const paperRaw = root.getElementById('print-paper-select')?.value || 'A4';
    const orientRaw = root.getElementById('print-orientation-select')?.value || 'portrait';
    const paper = ['A3', 'A4', 'A5'].includes(paperRaw) ? paperRaw : 'A4';
    const orientation = ['portrait', 'landscape'].includes(orientRaw) ? orientRaw : 'portrait';

    const printWin = window.open('', '_blank', 'width=1180,height=840');
    if (!printWin) {
      this._error = 'Popup-Fenster wurde blockiert. Bitte Popups für Home Assistant erlauben.';
      this._updateStatus();
      return;
    }

    const gb = this._getCurrentGuestbook();
    const theme = this._selectedTheme;
    const ct = gb.config.custom_theme && typeof gb.config.custom_theme === 'object' ? gb.config.custom_theme : {};
    const titleText = gb.config.title || `${THEME_LABELS[theme]}-Gästebuch`;
    const subtitleText = gb.config.subtitle || '';

    const THEME_BADGES = {
      toilet: '🧻 Örtliches Gästebuch',
      wedding: '💍 Hochzeits-Gästebuch',
      party: '🎉 Party-Gästebuch',
    };
    const CUSTOM_FONTS = {
      sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
      serif: 'Georgia, "Times New Roman", Times, serif',
      playful: '"Comic Sans MS", "Chalkboard SE", "Trebuchet MS", system-ui, sans-serif',
      mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',
    };
    const CUSTOM_SHADOWS = {
      none: 'none',
      soft: '0 4px 14px rgba(0, 0, 0, 0.07)',
      strong: '0 18px 44px rgba(0, 0, 0, 0.22)',
    };
    const hexToRgba = (hex, alpha) => {
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    };

    const TILE_ERAS = ['1980s', '1990s', '2000s', '2010s', '2020s'];
    let tileEraAttr = '';
    if (theme === 'toilet') {
      const era = gb.config.tile_era || 'all';
      if (era === 'all') {
        tileEraAttr = TILE_ERAS[Math.floor(Math.random() * TILE_ERAS.length)];
      } else if (TILE_ERAS.includes(era)) {
        tileEraAttr = era;
      }
    }

    const doc = printWin.document;
    doc.open();
    doc.write('<!doctype html><html lang="de"><head><meta charset="utf-8"><title></title><style></style></head><body class="dashboard-body"></body></html>');
    doc.close();
    doc.documentElement.setAttribute('data-theme', theme);
    if (tileEraAttr) {
      doc.body.setAttribute('data-tile-era', tileEraAttr);
    }
    doc.title = singleMode ? titleText : `${titleText} – Fotowand`;

    const styleEl = doc.querySelector('style');
    styleEl.textContent = `
      @page {
        size: ${paper} ${orientation};
        margin: 10mm;
      }
      *, *::before, *::after { box-sizing: border-box; }
      :root {
        --font-sans: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
        --font-display: var(--font-sans);
        --bg: #f4f1ea;
        --surface: #ffffff;
        --surface-alt: #f2ede2;
        --text: #222222;
        --text-muted: #5f5b52;
        --border: #ddd6c7;
        --accent: #2f6f4e;
        --accent-contrast: #ffffff;
        --accent-soft: rgba(47, 111, 78, 0.12);
        --radius: 16px;
        --shadow: 0 10px 30px rgba(0, 0, 0, 0.08);
      }
      :root[data-theme="toilet"] {
        --bg: #f4efe4;
        --surface: rgba(255, 253, 248, 0.94);
        --surface-alt: #f3ecdc;
        --text: #26231e;
        --text-muted: #665f53;
        --border: #d8ceb9;
        --accent: #1f7a74;
        --accent-soft: rgba(31, 122, 116, 0.13);
        --radius: 12px;
        --shadow: 0 6px 20px rgba(45, 38, 24, 0.09);
      }
      :root[data-theme="wedding"] {
        --font-display: Georgia, "Times New Roman", Times, serif;
        --bg: #fbf8f3;
        --surface: #ffffff;
        --surface-alt: #f4efe6;
        --text: #2f2b26;
        --text-muted: #756c60;
        --border: #e6dfd2;
        --accent: #6c8067;
        --accent-soft: rgba(108, 128, 103, 0.13);
        --radius: 18px;
        --shadow: 0 12px 32px rgba(72, 61, 44, 0.08);
      }
      :root[data-theme="party"] {
        --bg: #120d26;
        --surface: #221840;
        --surface-alt: #2d2054;
        --text: #f9f7ff;
        --text-muted: #c2b7e5;
        --border: #402d73;
        --accent: #ff3d8b;
        --accent-soft: rgba(255, 61, 139, 0.22);
        --radius: 16px;
        --shadow: 0 14px 36px rgba(0, 0, 0, 0.42);
      }
      body {
        margin: 0;
        min-height: 100vh;
        font-family: var(--font-sans);
        color: var(--text);
        background-color: var(--bg);
        line-height: 1.5;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      :root[data-theme="toilet"] body[data-tile-era="1980s"] {
        background-color: #dfd0b4;
        background-image:
          linear-gradient(to right, #7a6752 2px, transparent 2px),
          linear-gradient(to bottom, #7a6752 2px, transparent 2px),
          linear-gradient(135deg, rgba(168, 120, 74, 0.14) 25%, transparent 25%);
        background-size: 48px 48px, 48px 48px, 96px 96px;
      }
      :root[data-theme="toilet"] body[data-tile-era="1990s"] {
        background-color: #f4faf8;
        background-image:
          linear-gradient(45deg, #bfe3d7 25%, transparent 25%, transparent 75%, #bfe3d7 75%),
          linear-gradient(45deg, #bfe3d7 25%, transparent 25%, transparent 75%, #bfe3d7 75%);
        background-position: 0 0, 26px 26px;
        background-size: 52px 52px;
      }
      :root[data-theme="toilet"] body[data-tile-era="2000s"] {
        background-color: #cbeaf6;
        background-image:
          linear-gradient(to right, rgba(255, 255, 255, 0.85) 2px, transparent 2px),
          linear-gradient(to bottom, rgba(255, 255, 255, 0.85) 2px, transparent 2px),
          linear-gradient(135deg, rgba(14, 165, 233, 0.35) 25%, rgba(20, 184, 166, 0.32) 50%, rgba(56, 189, 248, 0.38) 75%);
        background-size: 22px 22px, 22px 22px, 66px 66px;
      }
      :root[data-theme="toilet"] body[data-tile-era="2010s"] {
        background-color: #f7f8fa;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='48' viewBox='0 0 96 48'%3E%3Crect width='96' height='48' fill='%23f8fafc'/%3E%3Cpath d='M0 0h96M0 24h96M48 0v24M0 24v24M96 24v24' stroke='%239ca3af' stroke-width='2'/%3E%3C/svg%3E");
        background-size: 96px 48px;
      }
      :root[data-theme="toilet"] body[data-tile-era="2020s"] {
        background-color: #e4e6df;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='56' height='100' viewBox='0 0 56 100'%3E%3Cg fill='none' stroke='%23aeb6aa' stroke-width='2'%3E%3Cpath d='M28 66L0 50V16L28 0l28 16v34L28 66z' fill='%23d7dfd3'/%3E%3Cpath d='M28 100L0 84V50l28 16 28-16v34L28 100z' fill='%23ebe9e2'/%3E%3C/g%3E%3C/svg%3E");
        background-size: 56px 100px;
      }
      body.has-custom-bg {
        background-size: cover !important;
        background-position: center !important;
        background-repeat: no-repeat !important;
      }
      body.has-custom-bg[data-bg-fit="contain"] { background-size: contain !important; }
      body.has-custom-bg[data-bg-fit="repeat"] { background-size: auto !important; background-repeat: repeat !important; }
      .no-print {
        display: flex;
        align-items: center;
        justify-content: space-between;
        flex-wrap: wrap;
        gap: 10px;
        margin: 12px auto 0;
        max-width: 1380px;
        padding: 10px 14px;
        background: rgba(255, 255, 255, 0.94);
        color: #1f2328;
        border: 1px solid #d0d7de;
        border-radius: 10px;
      }
      .no-print-actions { display: flex; gap: 8px; }
      .print-btn {
        padding: 7px 14px;
        border-radius: 8px;
        border: 1px solid #d0d7de;
        background: #ffffff;
        color: #1f2328;
        font: inherit;
        font-weight: 600;
        cursor: pointer;
      }
      .print-btn.primary {
        background: var(--accent);
        border-color: var(--accent);
        color: #ffffff;
      }
      .dashboard-shell {
        max-width: 1380px;
        margin: 0 auto;
        padding: 1.25rem;
      }
      .dashboard-hero {
        background: var(--surface);
        border: 1.5px solid var(--border);
        border-radius: var(--radius);
        padding: 1rem 1.25rem;
        box-shadow: var(--shadow);
        margin-bottom: 1.5rem;
      }
      .theme-badge {
        display: inline-block;
        padding: 0.3rem 0.85rem;
        border-radius: 999px;
        background: var(--accent-soft);
        color: var(--accent);
        font-size: 0.85rem;
        font-weight: 700;
        margin-bottom: 0.35rem;
      }
      .custom-header-img {
        display: block;
        max-width: min(360px, 100%);
        max-height: 120px;
        margin: 0 0 0.5rem;
        object-fit: contain;
        border-radius: 12px;
      }
      .dashboard-hero h1 {
        margin: 0.2rem 0 0.2rem;
        font-family: var(--font-display);
        font-size: 2rem;
        line-height: 1.15;
      }
      .subtitle {
        margin: 0;
        color: var(--text-muted);
        font-size: 1rem;
      }
      .photo-wall {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(${paper === 'A5' ? '210px' : '270px'}, 1fr));
        gap: 1.35rem;
        align-items: start;
      }
      .photo-wall.single {
        grid-template-columns: minmax(260px, 320px);
        justify-content: center;
        padding-top: 1.25rem;
      }
      .polaroid-card {
        position: relative;
        background: var(--surface);
        border: 1px solid var(--border);
        border-radius: 8px;
        padding: 1rem 1rem 1.2rem;
        box-shadow: var(--shadow);
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .polaroid-card[data-tilt="0"] { transform: rotate(-1.1deg); }
      .polaroid-card[data-tilt="1"] { transform: rotate(0.9deg); }
      .polaroid-card[data-tilt="2"] { transform: rotate(-0.5deg); }
      .polaroid-card[data-tilt="3"] { transform: rotate(1.2deg); }
      .polaroid-pin {
        position: absolute;
        top: -7px;
        left: 50%;
        width: 14px;
        height: 14px;
        margin-left: -7px;
        border-radius: 50%;
        background: var(--accent);
        border: 2px solid var(--surface);
        box-shadow: 0 2px 5px rgba(0, 0, 0, 0.25);
      }
      .polaroid-frame {
        background: #ffffff;
        border: 1px solid var(--border);
        border-radius: 4px;
        padding: 0.4rem;
        margin-bottom: 0.85rem;
      }
      .polaroid-drawing {
        display: block;
        width: 100%;
        height: auto;
        aspect-ratio: 4 / 3;
        object-fit: contain;
      }
      .polaroid-header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
      }
      .entry-author-wrap {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        min-width: 0;
      }
      .entry-mood { font-size: 1.25rem; line-height: 1; flex-shrink: 0; }
      .entry-author { font-weight: 700; font-size: 1rem; word-break: break-word; }
      .entry-time { font-size: 0.8rem; color: var(--text-muted); white-space: nowrap; }
      .polaroid-message {
        margin: 0 0 0.7rem;
        font-size: 1rem;
        line-height: 1.48;
        white-space: pre-wrap;
        word-break: break-word;
      }
      .entry-tags {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
        margin-bottom: 0.3rem;
      }
      .entry-tag {
        display: inline-block;
        padding: 0.18rem 0.55rem;
        border-radius: 999px;
        background: var(--surface);
        border: 1px solid var(--border);
        font-size: 0.78rem;
        color: var(--text-muted);
      }
      :root[data-card-border="solid"] .polaroid-card { border-style: solid !important; }
      :root[data-card-border="dashed"] .polaroid-card { border-style: dashed !important; }
      :root[data-card-border="none"] .polaroid-card { border-color: transparent !important; }
      @media print {
        .no-print { display: none !important; }
        .dashboard-shell { padding: 0; }
      }
    `;

    // Apply custom_theme overrides identically to dashboard.js
    const docRoot = doc.documentElement;
    const isHex = (v) => typeof v === 'string' && /^#[0-9a-fA-F]{6}$/.test(v);
    if (isHex(ct.bg_color)) {
      docRoot.style.setProperty('--bg', ct.bg_color);
      doc.body.style.backgroundColor = ct.bg_color;
    }
    const opacity = typeof ct.bg_opacity === 'number' && ct.bg_opacity >= 0.5 && ct.bg_opacity <= 1.0 ? ct.bg_opacity : null;
    if (isHex(ct.card_color)) {
      docRoot.style.setProperty('--surface', opacity !== null && opacity < 1 ? hexToRgba(ct.card_color, opacity) : ct.card_color);
      docRoot.style.setProperty('--surface-alt', isHex(ct.bg_color) ? ct.bg_color : ct.card_color);
    } else if (opacity !== null && opacity < 1 && typeof ct.bg_image === 'string' && VALID_THEME_IMAGE_RE.test(ct.bg_image)) {
      docRoot.style.setProperty('--surface', `rgba(255, 255, 255, ${opacity})`);
    }
    if (isHex(ct.accent_color)) {
      docRoot.style.setProperty('--accent', ct.accent_color);
      docRoot.style.setProperty('--accent-soft', hexToRgba(ct.accent_color, 0.16));
    }
    if (isHex(ct.text_color)) docRoot.style.setProperty('--text', ct.text_color);
    if (isHex(ct.muted_color)) docRoot.style.setProperty('--text-muted', ct.muted_color);
    if (isHex(ct.border_color)) docRoot.style.setProperty('--border', ct.border_color);
    if (typeof ct.card_radius === 'number' && ct.card_radius >= 0 && ct.card_radius <= 32) {
      docRoot.style.setProperty('--radius', `${Math.round(ct.card_radius)}px`);
    }
    if (ct.card_border_style && ct.card_border_style !== 'default') {
      docRoot.setAttribute('data-card-border', ct.card_border_style);
    }
    if (ct.shadow_strength && CUSTOM_SHADOWS[ct.shadow_strength]) {
      docRoot.style.setProperty('--shadow', CUSTOM_SHADOWS[ct.shadow_strength]);
    }
    if (ct.font_style && CUSTOM_FONTS[ct.font_style]) {
      docRoot.style.setProperty('--font-sans', CUSTOM_FONTS[ct.font_style]);
      docRoot.style.setProperty('--font-display', CUSTOM_FONTS[ct.font_style]);
    }
    if (typeof ct.bg_image === 'string' && VALID_THEME_IMAGE_RE.test(ct.bg_image)) {
      doc.body.style.backgroundImage = `url("${ct.bg_image}")`;
      doc.body.classList.add('has-custom-bg');
      if (ct.bg_image_fit) doc.body.dataset.bgFit = ct.bg_image_fit;
    }

    const toolbar = doc.createElement('div');
    toolbar.className = 'no-print';
    const info = doc.createElement('span');
    info.textContent = `Druckansicht: ${paper} · ${orientation === 'portrait' ? 'Hochkant' : 'Querformat'}`;
    const btnGroup = doc.createElement('div');
    btnGroup.className = 'no-print-actions';
    const nowBtn = doc.createElement('button');
    nowBtn.type = 'button';
    nowBtn.className = 'print-btn primary';
    nowBtn.textContent = '🖨️ Jetzt drucken';
    nowBtn.addEventListener('click', () => printWin.print());
    const closeBtn = doc.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'print-btn';
    closeBtn.textContent = 'Schließen';
    closeBtn.addEventListener('click', () => printWin.close());
    btnGroup.appendChild(nowBtn);
    btnGroup.appendChild(closeBtn);
    toolbar.appendChild(info);
    toolbar.appendChild(btnGroup);
    doc.body.appendChild(toolbar);

    const shell = doc.createElement('main');
    shell.className = 'dashboard-shell';

    if (!singleMode) {
      const hero = doc.createElement('header');
      hero.className = 'dashboard-hero';
      const badge = doc.createElement('span');
      badge.className = 'theme-badge';
      badge.textContent = THEME_BADGES[theme] || THEME_BADGES.toilet;
      hero.appendChild(badge);
      if (typeof ct.header_image === 'string' && VALID_THEME_IMAGE_RE.test(ct.header_image)) {
        const headerImg = doc.createElement('img');
        headerImg.className = 'custom-header-img';
        headerImg.alt = titleText;
        headerImg.src = ct.header_image;
        hero.appendChild(headerImg);
      }
      const h1 = doc.createElement('h1');
      h1.textContent = titleText;
      hero.appendChild(h1);
      if (subtitleText) {
        const sub = doc.createElement('p');
        sub.className = 'subtitle';
        sub.textContent = subtitleText;
        hero.appendChild(sub);
      }
      shell.appendChild(hero);
    }

    const wall = doc.createElement('section');
    wall.className = singleMode ? 'photo-wall single' : 'photo-wall';

    items.forEach((entry, idx) => {
      const card = doc.createElement('article');
      card.className = 'polaroid-card';
      card.setAttribute('data-tilt', String(idx % 4));

      const pin = doc.createElement('span');
      pin.className = 'polaroid-pin';
      pin.setAttribute('aria-hidden', 'true');
      card.appendChild(pin);

      if (isValidDrawing(entry.drawing)) {
        const frame = doc.createElement('div');
        frame.className = 'polaroid-frame';
        const img = doc.createElement('img');
        img.className = 'polaroid-drawing';
        img.alt = `Zeichnung von ${entry.author || 'Gast'}`;
        img.src = entry.drawing;
        frame.appendChild(img);
        card.appendChild(frame);
      }

      const header = doc.createElement('div');
      header.className = 'polaroid-header';
      const authorWrap = doc.createElement('div');
      authorWrap.className = 'entry-author-wrap';
      if (entry.mood) {
        const mood = doc.createElement('span');
        mood.className = 'entry-mood';
        mood.textContent = entry.mood;
        authorWrap.appendChild(mood);
      }
      const author = doc.createElement('span');
      author.className = 'entry-author';
      author.textContent = entry.author || 'Anonym';
      authorWrap.appendChild(author);

      const time = doc.createElement('span');
      time.className = 'entry-time';
      time.textContent = formatTimestamp(entry.created_at);

      header.appendChild(authorWrap);
      header.appendChild(time);
      card.appendChild(header);

      const msg = doc.createElement('p');
      msg.className = 'polaroid-message';
      msg.textContent = entry.message || '';
      card.appendChild(msg);

      if (entry.extra && typeof entry.extra === 'object') {
        const extraKeys = Object.keys(entry.extra).filter(
          (k) => entry.extra[k] !== null && entry.extra[k] !== undefined && String(entry.extra[k]).trim() !== ''
        );
        if (extraKeys.length > 0) {
          const tags = doc.createElement('div');
          tags.className = 'entry-tags';
          for (const key of extraKeys) {
            const tag = doc.createElement('span');
            tag.className = 'entry-tag';
            tag.textContent = `${key}: ${entry.extra[key]}`;
            tags.appendChild(tag);
          }
          card.appendChild(tags);
        }
      }

      wall.appendChild(card);
    });

    shell.appendChild(wall);
    doc.body.appendChild(shell);

    printWin.focus();
    setTimeout(() => {
      try {
        printWin.print();
      } catch (_err) {
        // User can use the manual print button in the preview window
      }
    }, 250);
  }

  _openLightbox(src, author) {
    if (!isValidDrawing(src)) return;
    const root = this.shadowRoot;
    const lightbox = root.getElementById('lightbox');
    const img = root.getElementById('lightbox-img');
    const caption = root.getElementById('lightbox-caption');
    if (!lightbox || !img || !caption) return;
    img.src = src;
    img.alt = `Zeichnung von ${author || 'Gast'}`;
    caption.textContent = `Zeichnung von ${author || 'Gast'}`;
    lightbox.hidden = false;
  }

  _closeLightbox() {
    const root = this.shadowRoot;
    const lightbox = root.getElementById('lightbox');
    const img = root.getElementById('lightbox-img');
    if (lightbox && !lightbox.hidden) {
      lightbox.hidden = true;
      if (img) img.removeAttribute('src');
    }
  }

  _renderShell() {
    this._rendered = true;
    const root = this.shadowRoot;
    root.innerHTML = `
      <style>
        :host {
          display: block;
          min-height: 100%;
          background: var(--primary-background-color, #f5f5f5);
          color: var(--primary-text-color, #212121);
          font-family: var(--paper-font-body1_-_font-family, Roboto, system-ui, sans-serif);
          box-sizing: border-box;
        }

        *, *::before, *::after {
          box-sizing: border-box;
        }

        [hidden] {
          display: none !important;
        }

        .toolbar {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 16px 24px;
          background: var(--app-header-background-color, var(--primary-color, #03a9f4));
          color: var(--app-header-text-color, var(--text-primary-color, #ffffff));
        }

        .toolbar h1 {
          margin: 0;
          font-size: 1.25rem;
          font-weight: 500;
        }

        .container {
          max-width: 960px;
          margin: 0 auto;
          padding: 20px 16px 40px;
          display: grid;
          gap: 16px;
        }

        .tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        .tab-btn {
          appearance: none;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 10px 14px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.14));
          background: var(--card-background-color, #ffffff);
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-weight: 600;
          cursor: pointer;
        }

        .tab-btn.active {
          border-color: var(--primary-color, #03a9f4);
          box-shadow: 0 0 0 1px var(--primary-color, #03a9f4);
        }

        .sub-tabs {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          border-bottom: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          padding-bottom: 10px;
        }

        .sub-tab-btn {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 8px 14px;
          border-radius: 8px;
          border: 1px solid transparent;
          background: transparent;
          color: var(--secondary-text-color, #727272);
          font: inherit;
          font-weight: 600;
          font-size: 0.92rem;
          cursor: pointer;
          transition: background 0.15s ease, color 0.15s ease, border-color 0.15s ease;
        }

        .sub-tab-btn:hover {
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.1));
          color: var(--primary-text-color, #212121);
        }

        .sub-tab-btn.active {
          background: var(--primary-color, #03a9f4);
          color: #ffffff;
        }

        .sub-tab-btn.active .tab-count {
          background: rgba(255, 255, 255, 0.24);
          color: #ffffff;
        }

        .tab-status, .status-pill {
          display: inline-flex;
          align-items: center;
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 0.75rem;
          font-weight: 600;
        }

        .tab-status.on, .status-pill.on {
          background: rgba(67, 160, 71, 0.16);
          color: var(--success-color, #2e7d32);
        }

        .tab-status.off, .status-pill.off {
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.16));
          color: var(--secondary-text-color, #727272);
        }

        .tab-count {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 22px;
          height: 22px;
          padding: 0 6px;
          border-radius: 999px;
          font-size: 0.75rem;
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.14));
          color: var(--primary-text-color, #212121);
        }

        .card {
          background: var(--card-background-color, #ffffff);
          color: var(--primary-text-color, #212121);
          border-radius: var(--ha-card-border-radius, 12px);
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          padding: 20px;
          box-shadow: var(--ha-card-box-shadow, 0 2px 6px rgba(0, 0, 0, 0.06));
        }

        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 14px;
        }

        .card-title {
          margin: 0;
          font-size: 1.1rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .url-list {
          display: grid;
          gap: 8px;
        }

        .url-box {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          padding: 12px 14px;
          border-radius: 8px;
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.1));
        }

        .url-info {
          display: flex;
          align-items: center;
          gap: 10px;
          flex-wrap: wrap;
          min-width: 0;
        }

        .url-label {
          font-size: 0.8rem;
          font-weight: 600;
          color: var(--secondary-text-color, #727272);
          min-width: 78px;
        }

        .url-box a {
          color: var(--primary-color, #03a9f4);
          font-weight: 600;
          text-decoration: none;
          word-break: break-all;
        }

        .url-box a:hover {
          text-decoration: underline;
        }

        .hint {
          margin: 0 0 10px;
          color: var(--secondary-text-color, #727272);
          font-size: 0.92rem;
        }

        .form-grid {
          display: grid;
          gap: 14px;
        }

        .field {
          display: grid;
          gap: 6px;
        }

        label {
          font-size: 0.9rem;
          font-weight: 500;
          color: var(--secondary-text-color, #727272);
        }

        input, select, textarea {
          width: 100%;
          padding: 10px 12px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
          background: var(--primary-background-color, #fafafa);
          color: var(--primary-text-color, #212121);
          font: inherit;
        }

        input:focus, select:focus, textarea:focus {
          outline: 2px solid var(--primary-color, #03a9f4);
          outline-offset: 1px;
        }

        .sub-section {
          display: grid;
          gap: 10px;
          padding-top: 8px;
          border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.1));
        }

        .sub-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          flex-wrap: wrap;
        }

        .sub-header h3 {
          margin: 0;
          font-size: 0.96rem;
          font-weight: 600;
        }

        .editor-list {
          display: grid;
          gap: 8px;
        }

        .editor-row {
          display: grid;
          grid-template-columns: auto 76px 1fr auto auto;
          gap: 8px;
          align-items: center;
        }

        .drag-handle {
          cursor: grab;
          user-select: none;
          color: var(--secondary-text-color, #727272);
          font-size: 1.05rem;
          padding: 4px 6px;
          border-radius: 6px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
        }

        .drag-handle:active {
          cursor: grabbing;
        }

        .move-controls {
          display: inline-flex;
          gap: 4px;
          align-items: center;
        }

        .btn-move {
          padding: 4px 8px;
          font-size: 0.82rem;
          min-width: 28px;
          line-height: 1.2;
        }

        .dragging {
          opacity: 0.45;
        }

        .drag-over {
          outline: 2px dashed var(--primary-color, #03a9f4);
          outline-offset: 2px;
        }

        .mood-groups-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
          gap: 10px;
        }

        .emoji-input {
          text-align: center;
          font-size: 1.1rem;
        }

        .field-block {
          display: grid;
          gap: 8px;
          padding: 10px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.05));
        }

        .field-block-top {
          display: grid;
          grid-template-columns: auto 1fr 140px auto auto;
          gap: 8px;
          align-items: center;
        }

        .wizard-steps {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          margin-bottom: 14px;
        }

        .preset-row {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
          align-items: center;
          margin-bottom: 6px;
        }

        .checkbox-row {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 0.92rem;
          cursor: pointer;
        }

        .checkbox-row input[type="checkbox"] {
          width: 18px;
          height: 18px;
          accent-color: var(--primary-color, #03a9f4);
          cursor: pointer;
        }

        .wizard-step-pill {
          appearance: none;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.16));
          background: var(--secondary-background-color, #eeeeee);
          color: var(--primary-text-color, #212121);
          border-radius: 999px;
          padding: 6px 14px;
          font: inherit;
          font-size: 0.86rem;
          font-weight: 600;
          cursor: pointer;
        }

        .wizard-step-pill.active {
          background: var(--primary-color, #03a9f4);
          color: var(--text-primary-color, #ffffff);
          border-color: transparent;
        }

        .color-row {
          display: grid;
          grid-template-columns: 150px 54px 1fr auto;
          gap: 10px;
          align-items: center;
        }

        .color-row input[type="color"] {
          width: 54px;
          height: 36px;
          padding: 2px;
          cursor: pointer;
        }

        .img-upload-box {
          display: grid;
          gap: 8px;
          padding: 12px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.05));
        }

        .img-preview-thumb {
          max-width: 200px;
          max-height: 110px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          object-fit: cover;
        }

        .wizard-preview-box {
          padding: 20px;
          border-radius: 12px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          display: grid;
          gap: 12px;
        }

        .wizard-preview-card {
          padding: 16px;
          border-radius: 10px;
          box-shadow: 0 4px 14px rgba(0, 0, 0, 0.12);
          display: grid;
          gap: 8px;
        }

        .wizard-preview-header-img {
          max-height: 64px;
          max-width: 180px;
          object-fit: contain;
          border-radius: 6px;
        }

        .wizard-preview-btn {
          justify-self: start;
          border: none;
          border-radius: 8px;
          padding: 8px 14px;
          font-weight: 600;
          font-size: 0.86rem;
        }

        .wizard-nav {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 10px;
          margin-top: 14px;
          padding-top: 12px;
          border-top: 1px solid var(--divider-color, rgba(0, 0, 0, 0.1));
        }

        .actions {
          display: flex;
          gap: 10px;
          flex-wrap: wrap;
          align-items: center;
        }

        .btn {
          appearance: none;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.18));
          background: var(--secondary-background-color, #eeeeee);
          color: var(--primary-text-color, #212121);
          border-radius: 8px;
          padding: 8px 14px;
          font: inherit;
          font-size: 0.9rem;
          font-weight: 500;
          cursor: pointer;
          transition: opacity 0.15s ease;
        }

        .btn:hover:not(:disabled) {
          opacity: 0.88;
        }

        .btn:disabled {
          opacity: 0.5;
          cursor: not-allowed;
        }

        .btn-primary {
          background: var(--primary-color, #03a9f4);
          color: var(--text-primary-color, #ffffff);
          border-color: transparent;
        }

        .btn-warning {
          background: rgba(255, 152, 0, 0.16);
          color: var(--warning-color, #e65100);
          border-color: rgba(255, 152, 0, 0.4);
        }

        .btn-toolbar {
          background: rgba(255, 255, 255, 0.16);
          color: inherit;
          border-color: rgba(255, 255, 255, 0.3);
        }

        .btn-danger {
          background: transparent;
          color: var(--error-color, #db4437);
          border-color: var(--error-color, #db4437);
          padding: 6px 12px;
          font-size: 0.85rem;
        }

        .banner {
          padding: 12px 14px;
          border-radius: 8px;
          font-size: 0.92rem;
          font-weight: 500;
        }

        .banner.info {
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.12));
          color: var(--primary-text-color, #212121);
        }

        .banner.success {
          background: rgba(67, 160, 71, 0.14);
          color: var(--success-color, #2e7d32);
          border: 1px solid rgba(67, 160, 71, 0.35);
        }

        .banner.error {
          background: rgba(219, 68, 55, 0.14);
          color: var(--error-color, #db4437);
          border: 1px solid rgba(219, 68, 55, 0.35);
        }

        .count-badge {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-width: 24px;
          height: 24px;
          padding: 0 8px;
          border-radius: 999px;
          background: var(--primary-color, #03a9f4);
          color: var(--text-primary-color, #ffffff);
          font-size: 0.8rem;
          font-weight: 600;
        }

        .entries-list {
          display: grid;
          gap: 12px;
        }

        .print-bar {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 10px;
          padding: 10px 12px;
          margin-bottom: 14px;
          border-radius: 8px;
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.1));
        }

        .print-bar label {
          font-size: 0.84rem;
          font-weight: 600;
          color: var(--secondary-text-color, #727272);
        }

        .print-bar select {
          padding: 6px 10px;
          border-radius: 6px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
          background: var(--card-background-color, #ffffff);
          color: var(--primary-text-color, #212121);
          font: inherit;
          font-size: 0.88rem;
        }

        .entry-item {
          padding: 14px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--primary-background-color, rgba(127, 127, 127, 0.04));
          display: grid;
          gap: 8px;
        }

        .entry-header {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }

        .entry-meta {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
        }

        .entry-mood {
          font-size: 1.2rem;
          line-height: 1;
        }

        .entry-author {
          font-size: 0.98rem;
        }

        .entry-time {
          font-size: 0.82rem;
          color: var(--secondary-text-color, #727272);
        }

        .entry-message {
          margin: 0;
          white-space: pre-wrap;
          word-break: break-word;
          line-height: 1.45;
        }

        .entry-extras {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }

        .pill {
          display: inline-block;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 0.78rem;
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.14));
          color: var(--secondary-text-color, #616161);
        }

        .entry-drawing-wrap {
          margin-top: 2px;
        }

        .drawing-btn {
          padding: 0;
          border: none;
          background: transparent;
          cursor: zoom-in;
          display: inline-block;
          border-radius: 8px;
        }

        .entry-drawing {
          max-width: 220px;
          max-height: 140px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          background: #ffffff;
          display: block;
        }

        .empty-state {
          margin: 8px 0;
          color: var(--secondary-text-color, #727272);
          text-align: center;
          padding: 20px 8px;
        }

        .lightbox {
          position: fixed;
          inset: 0;
          z-index: 9999;
          background: rgba(0, 0, 0, 0.78);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 20px;
        }

        .lightbox[hidden] {
          display: none;
        }

        .lightbox-dialog {
          position: relative;
          max-width: min(92vw, 760px);
          max-height: 90vh;
          background: var(--card-background-color, #ffffff);
          color: var(--primary-text-color, #212121);
          border-radius: 12px;
          padding: 16px;
          display: grid;
          gap: 10px;
          box-shadow: 0 12px 36px rgba(0, 0, 0, 0.35);
        }

        .lightbox-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
        }

        .lightbox-caption {
          font-weight: 600;
          font-size: 0.95rem;
        }

        .lightbox-close {
          appearance: none;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.2));
          background: var(--secondary-background-color, #eeeeee);
          color: var(--primary-text-color, #212121);
          border-radius: 8px;
          width: 32px;
          height: 32px;
          font-size: 1rem;
          line-height: 1;
          cursor: pointer;
        }

        .lightbox-img {
          max-width: 100%;
          max-height: calc(90vh - 90px);
          object-fit: contain;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          background: #ffffff;
          display: block;
        }
      </style>

      <header class="toolbar">
        <h1>Gästebuch Verwaltung</h1>
        <button id="refresh-btn" type="button" class="btn btn-toolbar">Aktualisieren</button>
      </header>

      <main class="container">
        <div id="status-banner" class="banner" hidden></div>

        <nav id="theme-tabs" class="tabs" aria-label="Gästebuch-Designs"></nav>

        <nav id="section-tabs" class="sub-tabs" role="tablist" aria-label="Bereiche">
          <button type="button" class="sub-tab-btn active" role="tab" aria-selected="true" data-section="access">🔗 Zugang</button>
          <button type="button" class="sub-tab-btn" role="tab" aria-selected="false" data-section="entries">
            📝 Einträge
            <span id="tab-entries-count" class="tab-count">0</span>
          </button>
          <button type="button" class="sub-tab-btn" role="tab" aria-selected="false" data-section="settings">⚙️ Einstellungen</button>
          <button type="button" class="sub-tab-btn" role="tab" aria-selected="false" data-section="design">🎨 Theme-Editor</button>
        </nav>

        <section class="card" data-section-tab="access">
          <div class="card-header">
            <h2 class="card-title">
              Gäste-Zugang (lokales WLAN)
              <span id="enabled-state-pill" class="status-pill off">Deaktiviert</span>
            </h2>
            <button id="toggle-enabled-btn" type="button" class="btn btn-primary">Aktivieren</button>
          </div>
          <div id="url-box-wrap">
            <p class="hint">Gäste können dieses Gästebuch ohne Home-Assistant-Login unter folgender Adresse aufrufen:</p>
            <div class="url-list">
              <div class="url-box">
                <div class="url-info">
                  <span class="url-label">Formular</span>
                  <a id="guest-url-link" href="#" target="_blank" rel="noopener noreferrer"></a>
                </div>
                <button id="copy-url-btn" type="button" class="btn">URL kopieren</button>
              </div>
              <div class="url-box">
                <div class="url-info">
                  <span class="url-label">Dashboard</span>
                  <a id="dashboard-url-link" href="#" target="_blank" rel="noopener noreferrer"></a>
                </div>
                <button id="copy-dashboard-url-btn" type="button" class="btn">URL kopieren</button>
              </div>
            </div>
          </div>
          <p id="disabled-hint" class="hint" hidden>Dieses Gästebuch ist derzeit deaktiviert. Vorhandene Einträge bleiben gespeichert.</p>
        </section>

        <section class="card" data-section-tab="settings" hidden>
          <div class="card-header">
            <h2 class="card-title">Einstellungen</h2>
          </div>
          <form id="settings-form" class="form-grid">
            <div class="field">
              <label for="port-input">Port (60000–65535)</label>
              <input id="port-input" name="port" type="number" min="60000" max="65535" required />
            </div>
            <div class="field">
              <label for="title-input">Titel</label>
              <input id="title-input" name="title" type="text" maxlength="100" placeholder="z. B. Unser Gästebuch" />
            </div>
            <div class="field">
              <label for="subtitle-input">Untertitel</label>
              <input id="subtitle-input" name="subtitle" type="text" maxlength="200" placeholder="z. B. Hinterlasst uns eine Nachricht!" />
            </div>
            <div class="sub-section">
              <div class="sub-header">
                <h3>Stimmungen</h3>
                <button id="add-mood-btn" type="button" class="btn">+ Stimmung hinzufügen</button>
              </div>
              <div class="mood-groups-grid">
                <div class="field">
                  <label for="mood-group-1">Stimmungs-Gruppe 1 (optional)</label>
                  <input id="mood-group-1" name="mood_group_1" type="text" maxlength="40" placeholder="z. B. Vor dem Kacken" />
                </div>
                <div class="field">
                  <label for="mood-group-2">Stimmungs-Gruppe 2 (optional)</label>
                  <input id="mood-group-2" name="mood_group_2" type="text" maxlength="40" placeholder="z. B. Nach dem Kacken" />
                </div>
              </div>
              <div id="moods-editor-list" class="editor-list"></div>
            </div>
            <div class="sub-section">
              <div class="sub-header">
                <h3>Formular-Felder / Fragen</h3>
                <button id="add-field-btn" type="button" class="btn">+ Feld hinzufügen</button>
              </div>
              <div id="fields-editor-list" class="editor-list"></div>
            </div>
            <div class="actions">
              <button id="save-btn" type="submit" class="btn btn-primary">Einstellungen speichern</button>
            </div>
          </form>
        </section>

        <section class="card" data-section-tab="design" hidden>
          <div class="card-header">
            <h2 class="card-title">🎨 Theme-Editor (Wizard)</h2>
          </div>
          <div class="wizard-steps">
            <button type="button" class="wizard-step-pill active" data-step="1">1. Farben &amp; Stil</button>
            <button type="button" class="wizard-step-pill" data-step="2">2. Hintergrund &amp; Bilder</button>
            <button type="button" class="wizard-step-pill" data-step="3">3. Vorschau &amp; Speichern</button>
          </div>

          <div id="wizard-step-1" class="form-grid">
            <div class="preset-row">
              <span class="hint" style="margin:0;">Schnell-Vorlagen:</span>
              <button type="button" class="btn ct-preset-btn" data-preset="default">Standard</button>
              <button type="button" class="btn ct-preset-btn" data-preset="dark">Dunkel &amp; Edel</button>
              <button type="button" class="btn ct-preset-btn" data-preset="pastel">Pastell &amp; Sanft</button>
              <button type="button" class="btn ct-preset-btn" data-preset="neon">Neon Party</button>
            </div>
            <div class="color-row">
              <label for="ct-bg_color">Hintergrundfarbe</label>
              <input id="ct-bg_color" type="color" />
              <span id="ct-bg_color-val" class="pill">Standard</span>
              <button type="button" class="btn ct-reset-color" data-key="bg_color">Zurücksetzen</button>
            </div>
            <div class="color-row">
              <label for="ct-card_color">Kartenfarbe</label>
              <input id="ct-card_color" type="color" />
              <span id="ct-card_color-val" class="pill">Standard</span>
              <button type="button" class="btn ct-reset-color" data-key="card_color">Zurücksetzen</button>
            </div>
            <div class="color-row">
              <label for="ct-accent_color">Akzentfarbe</label>
              <input id="ct-accent_color" type="color" />
              <span id="ct-accent_color-val" class="pill">Standard</span>
              <button type="button" class="btn ct-reset-color" data-key="accent_color">Zurücksetzen</button>
            </div>
            <div class="color-row">
              <label for="ct-text_color">Textfarbe</label>
              <input id="ct-text_color" type="color" />
              <span id="ct-text_color-val" class="pill">Standard</span>
              <button type="button" class="btn ct-reset-color" data-key="text_color">Zurücksetzen</button>
            </div>
            <div class="color-row">
              <label for="ct-muted_color">Sekundärtext-Farbe</label>
              <input id="ct-muted_color" type="color" />
              <span id="ct-muted_color-val" class="pill">Standard</span>
              <button type="button" class="btn ct-reset-color" data-key="muted_color">Zurücksetzen</button>
            </div>
            <div class="color-row">
              <label for="ct-border_color">Rahmenfarbe</label>
              <input id="ct-border_color" type="color" />
              <span id="ct-border_color-val" class="pill">Standard</span>
              <button type="button" class="btn ct-reset-color" data-key="border_color">Zurücksetzen</button>
            </div>
            <div class="field">
              <label for="ct-font_style">Schriftart</label>
              <select id="ct-font_style">
                <option value="default">Standard (Theme-Vorgabe)</option>
                <option value="sans">Modern (Sans-Serif)</option>
                <option value="serif">Elegant (Serif)</option>
                <option value="playful">Verspielt (Playful)</option>
                <option value="mono">Technisch (Monospace)</option>
              </select>
            </div>
            <div class="field">
              <label for="ct-card_radius">Karten-Eckenrundung: <strong id="ct-card_radius-val">Standard</strong></label>
              <input id="ct-card_radius" type="range" min="0" max="32" step="2" value="16" />
            </div>
            <div class="field">
              <label for="ct-card_border_style">Karten-Rahmenstil</label>
              <select id="ct-card_border_style">
                <option value="default">Standard (Theme-Vorgabe)</option>
                <option value="solid">Durchgezogen</option>
                <option value="dashed">Gestrichelt</option>
                <option value="none">Ohne Rahmen</option>
              </select>
            </div>
            <div class="field">
              <label for="ct-shadow_strength">Karten-Schatten</label>
              <select id="ct-shadow_strength">
                <option value="default">Standard (Theme-Vorgabe)</option>
                <option value="none">Kein Schatten</option>
                <option value="soft">Dezent</option>
                <option value="strong">Kräftig</option>
              </select>
            </div>
          </div>

          <div id="wizard-step-2" class="form-grid" hidden>
            <div id="tile-era-field" class="img-upload-box">
              <div class="field">
                <label for="tile-era-select">Fliesen-Epoche (Klo-Theme)</label>
                <select id="tile-era-select" name="tile_era">
                  <option value="all">Alle (automatisch wechselnd)</option>
                  <option value="plain">Einfacher Hintergrund</option>
                  <option value="1980s">1980er (Bahama-Beige)</option>
                  <option value="1990s">1990er (Weiß &amp; Mint)</option>
                  <option value="2000s">2000er (Glasmosaik)</option>
                  <option value="2010s">2010er (Metro-Fliesen)</option>
                  <option value="2020s">2020er (Salbei-Hexagon)</option>
                </select>
              </div>
              <label class="checkbox-row" for="ct-tile_era_on_form">
                <input id="ct-tile_era_on_form" type="checkbox" />
                <span>Fliesen-Hintergrund auch im Formular (<code>/</code>) aktivieren</span>
              </label>
            </div>
            <div class="img-upload-box">
              <label for="ct-bg_image-input">Hintergrundbild (optional)</label>
              <input id="ct-bg_image-input" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" />
              <div class="field">
                <label for="ct-bg_image_fit">Hintergrundbild-Darstellung</label>
                <select id="ct-bg_image_fit">
                  <option value="cover">Flächendeckend (Cover)</option>
                  <option value="contain">Komplett sichtbar (Contain)</option>
                  <option value="repeat">Gekachelt (Repeat)</option>
                </select>
              </div>
              <img id="ct-bg_image-preview" class="img-preview-thumb" alt="Hintergrundbild Vorschau" hidden />
              <div>
                <button id="ct-bg_image-remove" type="button" class="btn btn-danger" hidden>Bild entfernen</button>
              </div>
            </div>
            <div class="img-upload-box">
              <label for="ct-header_image-input">Header- / Logo-Bild (optional)</label>
              <input id="ct-header_image-input" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" />
              <img id="ct-header_image-preview" class="img-preview-thumb" alt="Header-Bild Vorschau" hidden />
              <div>
                <button id="ct-header_image-remove" type="button" class="btn btn-danger" hidden>Bild entfernen</button>
              </div>
            </div>
            <div class="field">
              <label for="ct-bg_opacity">Karten-Deckkraft (Lesbarkeit): <strong id="ct-bg_opacity-val">95%</strong></label>
              <input id="ct-bg_opacity" type="range" min="0.50" max="1.0" step="0.05" value="0.95" />
            </div>
          </div>

          <div id="wizard-step-3" class="form-grid" hidden>
            <div id="wizard-preview-box" class="wizard-preview-box">
              <div id="wizard-preview-card" class="wizard-preview-card">
                <img id="wizard-preview-header-img" class="wizard-preview-header-img" alt="Logo" hidden />
                <strong id="wizard-preview-title">Gästebuch</strong>
                <span id="wizard-preview-subtitle">Beispiel-Eintrag: „Super Party und tolle Stimmung!“</span>
                <button id="wizard-preview-btn" type="button" class="wizard-preview-btn">Eintrag absenden</button>
              </div>
            </div>
            <div class="actions">
              <button id="wizard-save-btn" type="button" class="btn btn-primary">Theme speichern</button>
              <button id="wizard-reset-btn" type="button" class="btn btn-danger">Standard-Theme wiederherstellen</button>
            </div>
          </div>

          <div class="wizard-nav">
            <button id="wizard-prev-btn" type="button" class="btn">Zurück</button>
            <button id="wizard-next-btn" type="button" class="btn btn-primary">Weiter</button>
          </div>
        </section>

        <section class="card" data-section-tab="entries" hidden>
          <div class="card-header">
            <h2 class="card-title">
              Einträge verwalten
              <span id="entries-count" class="count-badge">0</span>
            </h2>
            <div class="actions">
              <button id="export-btn" type="button" class="btn">JSON exportieren</button>
              <button id="reset-btn" type="button" class="btn btn-danger">Gästebuch zurücksetzen</button>
            </div>
          </div>
          <div class="print-bar">
            <label for="print-paper-select">Druckformat</label>
            <select id="print-paper-select" aria-label="Papierformat">
              <option value="A4" selected>A4</option>
              <option value="A3">A3</option>
              <option value="A5">A5</option>
            </select>
            <label for="print-orientation-select">Ausrichtung</label>
            <select id="print-orientation-select" aria-label="Ausrichtung">
              <option value="portrait" selected>Hochkant</option>
              <option value="landscape">Querformat</option>
            </select>
            <button id="print-dashboard-btn" type="button" class="btn btn-primary">🖨️ Dashboard drucken</button>
          </div>
          <div id="entries-list" class="entries-list"></div>
        </section>
      </main>

      <div id="lightbox" class="lightbox" hidden role="dialog" aria-modal="true" aria-labelledby="lightbox-caption">
        <div class="lightbox-dialog">
          <div class="lightbox-header">
            <span id="lightbox-caption" class="lightbox-caption"></span>
            <button id="lightbox-close" type="button" class="lightbox-close" aria-label="Schließen">✕</button>
          </div>
          <img id="lightbox-img" class="lightbox-img" alt="" />
        </div>
      </div>
    `;

    root.querySelectorAll('.sub-tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => this._selectSection(btn.dataset.section));
    });
    root.getElementById('refresh-btn').addEventListener('click', () => this._loadState());
    root.getElementById('toggle-enabled-btn').addEventListener('click', () => this._toggleEnabled());
    root.getElementById('copy-url-btn').addEventListener('click', () => this._copyUrl('', 'Gäste-URL kopiert.'));
    root.getElementById('copy-dashboard-url-btn').addEventListener('click', () => this._copyUrl('/Dashboard', 'Dashboard-URL kopiert.'));
    root.getElementById('settings-form').addEventListener('submit', (e) => this._saveConfig(e));
    root.getElementById('add-mood-btn').addEventListener('click', () => {
      if (this._draftMoods.length >= 20) return;
      this._draftMoods.push({ emoji: '😊', label: '' });
      this._renderMoodsEditor();
    });
    root.getElementById('add-field-btn').addEventListener('click', () => {
      if (this._draftExtraFields.length >= 16) return;
      this._draftExtraFields.push({ key: '', label: '', type: 'text', placeholder: '', optionsText: '', maxLength: 80 });
      this._renderExtraFieldsEditor();
    });
    root.getElementById('export-btn').addEventListener('click', () => this._exportJson());
    root.getElementById('print-dashboard-btn').addEventListener('click', () => {
      const gb = this._getCurrentGuestbook();
      this._printEntries(gb.entries || [], false);
    });
    root.getElementById('reset-btn').addEventListener('click', () => this._resetGuestbook());
    root.getElementById('lightbox-close').addEventListener('click', () => this._closeLightbox());
    root.getElementById('lightbox').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        this._closeLightbox();
      }
    });

    // Theme-Editor Wizard listeners
    root.querySelectorAll('.wizard-step-pill').forEach((pill) => {
      pill.addEventListener('click', () => this._setWizardStep(Number(pill.dataset.step)));
    });
    root.getElementById('wizard-prev-btn').addEventListener('click', () => this._setWizardStep(this._wizardStep - 1));
    root.getElementById('wizard-next-btn').addEventListener('click', () => this._setWizardStep(this._wizardStep + 1));

    root.querySelectorAll('.ct-preset-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const preset = THEME_PRESETS[btn.dataset.preset];
        if (!preset) return;
        const preservedBg = this._draftCustomTheme.bg_image;
        const preservedHeader = this._draftCustomTheme.header_image;
        this._draftCustomTheme = { ...preset.theme };
        if (preservedBg) this._draftCustomTheme.bg_image = preservedBg;
        if (preservedHeader) this._draftCustomTheme.header_image = preservedHeader;
        this._renderThemeWizard();
      });
    });

    for (const key of ['bg_color', 'card_color', 'accent_color', 'text_color', 'muted_color', 'border_color']) {
      root.getElementById(`ct-${key}`).addEventListener('input', (e) => {
        this._draftCustomTheme[key] = e.target.value;
        this._renderThemeWizard();
      });
    }
    root.querySelectorAll('.ct-reset-color').forEach((btn) => {
      btn.addEventListener('click', () => {
        delete this._draftCustomTheme[btn.dataset.key];
        this._renderThemeWizard();
      });
    });
    root.getElementById('ct-font_style').addEventListener('change', (e) => {
      this._draftCustomTheme.font_style = e.target.value;
      this._renderThemeWizard();
    });
    root.getElementById('ct-card_radius').addEventListener('input', (e) => {
      this._draftCustomTheme.card_radius = Number(e.target.value);
      this._renderThemeWizard();
    });
    root.getElementById('ct-card_border_style').addEventListener('change', (e) => {
      this._draftCustomTheme.card_border_style = e.target.value;
      this._renderThemeWizard();
    });
    root.getElementById('ct-shadow_strength').addEventListener('change', (e) => {
      this._draftCustomTheme.shadow_strength = e.target.value;
      this._renderThemeWizard();
    });
    root.getElementById('tile-era-select').addEventListener('change', (e) => {
      this._draftTileEra = e.target.value;
      this._renderThemeWizard();
    });
    root.getElementById('ct-tile_era_on_form').addEventListener('change', (e) => {
      this._draftTileEraOnForm = Boolean(e.target.checked);
      this._renderThemeWizard();
    });
    root.getElementById('ct-bg_image_fit').addEventListener('change', (e) => {
      this._draftCustomTheme.bg_image_fit = e.target.value;
      this._renderThemeWizard();
    });
    root.getElementById('ct-bg_image-input').addEventListener('change', (e) => {
      this._handleThemeImageUpload('bg_image', e.target, 1600);
    });
    root.getElementById('ct-header_image-input').addEventListener('change', (e) => {
      this._handleThemeImageUpload('header_image', e.target, 800);
    });
    root.getElementById('ct-bg_image-remove').addEventListener('click', () => {
      delete this._draftCustomTheme.bg_image;
      this._renderThemeWizard();
    });
    root.getElementById('ct-header_image-remove').addEventListener('click', () => {
      delete this._draftCustomTheme.header_image;
      this._renderThemeWizard();
    });
    root.getElementById('ct-bg_opacity').addEventListener('input', (e) => {
      this._draftCustomTheme.bg_opacity = Number(e.target.value);
      this._renderThemeWizard();
    });
    root.getElementById('wizard-save-btn').addEventListener('click', () => this._saveCustomTheme(false));
    root.getElementById('wizard-reset-btn').addEventListener('click', () => this._saveCustomTheme(true));

    this._renderAll();
  }
}

if (!customElements.get('guestbook-admin-panel')) {
  customElements.define('guestbook-admin-panel', GuestbookAdminPanel);
}
