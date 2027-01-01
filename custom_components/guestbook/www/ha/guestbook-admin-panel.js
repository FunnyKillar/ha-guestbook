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

const VALID_DRAWING_PREFIX = 'data:image/png;base64,';

function createEmptyGuestbooks() {
  return {
    toilet: { config: { title: '', subtitle: '', theme: 'toilet', port: 60001, enabled: true, tile_era: 'all', mood_groups: ['Vor dem Kacken', 'Nach dem Kacken'] }, entries: [], count: 0 },
    wedding: { config: { title: '', subtitle: '', theme: 'wedding', port: 60002, enabled: false, mood_groups: [] }, entries: [], count: 0 },
    party: { config: { title: '', subtitle: '', theme: 'party', port: 60003, enabled: false, mood_groups: [] }, entries: [], count: 0 },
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
    this._guestbooks = createEmptyGuestbooks();
    this._draftMoods = [];
    this._draftExtraFields = [];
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
          ...(theme === 'toilet' ? { tile_era: cfg.tile_era || 'all' } : {}),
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
      if (theme === 'toilet') {
        const tileEraEl = root.getElementById('tile-era-select');
        if (tileEraEl) {
          payload.tile_era = tileEraEl.value || 'all';
        }
      }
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

  _renderAll() {
    this._renderTabs();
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
    const tileEraField = root.getElementById('tile-era-field');
    const tileEraEl = root.getElementById('tile-era-select');
    if (portEl) portEl.value = String(gb.config.port || DEFAULT_PORTS[this._selectedTheme]);
    if (titleEl) titleEl.value = gb.config.title || '';
    if (subtitleEl) subtitleEl.value = gb.config.subtitle || '';
    if (tileEraField) tileEraField.hidden = this._selectedTheme !== 'toilet';
    if (tileEraEl && this._selectedTheme === 'toilet') {
      tileEraEl.value = gb.config.tile_era || 'all';
    }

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

      const deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'btn btn-danger';
      deleteBtn.textContent = 'Löschen';
      deleteBtn.addEventListener('click', () => this._deleteEntry(entry));

      header.appendChild(meta);
      header.appendChild(deleteBtn);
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

        <section class="card">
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

        <section class="card">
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
            <div id="tile-era-field" class="field">
              <label for="tile-era-select">Fliesen-Epoche (Dashboard)</label>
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

        <section class="card">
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
    root.getElementById('reset-btn').addEventListener('click', () => this._resetGuestbook());
    root.getElementById('lightbox-close').addEventListener('click', () => this._closeLightbox());
    root.getElementById('lightbox').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        this._closeLightbox();
      }
    });

    this._renderAll();
  }
}

if (!customElements.get('guestbook-admin-panel')) {
  customElements.define('guestbook-admin-panel', GuestbookAdminPanel);
}
