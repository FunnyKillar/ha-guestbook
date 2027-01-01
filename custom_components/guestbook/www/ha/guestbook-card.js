const THEME_BADGES = {
  toilet: '🚽 Klo / WC',
  wedding: '💍 Hochzeit',
  party: '🎉 Party',
};

const VALID_DRAWING_PREFIX = 'data:image/png;base64,';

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

class GuestbookCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this._config = {
      entity: 'sensor.guestbook_toilet_entries',
      max_entries: 5,
    };
    this._hass = null;
    this._renderedShell = false;
    this._onKeyDown = (e) => {
      if (e.key === 'Escape') {
        this._closeLightbox();
      }
    };
  }

  connectedCallback() {
    if (!this._renderedShell) {
      this._renderShell();
    }
    window.addEventListener('keydown', this._onKeyDown);
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._onKeyDown);
  }

  static getStubConfig() {
    return {
      entity: 'sensor.guestbook_toilet_entries',
      max_entries: 5,
    };
  }

  setConfig(config) {
    const rawMax = Number(config?.max_entries);
    const maxEntries = Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : 5;
    this._config = {
      ...config,
      entity: config?.entity || 'sensor.guestbook_toilet_entries',
      max_entries: maxEntries,
    };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    const stateObj = this._hass?.states?.[this._config.entity];
    const entries = stateObj?.attributes?.entries;
    const count = Array.isArray(entries)
      ? Math.min(entries.length, this._config.max_entries)
      : 0;
    return Math.max(2, 1 + count);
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
    this._renderedShell = true;
    const root = this.shadowRoot;
    root.innerHTML = `
      <style>
        :host {
          display: block;
        }

        ha-card {
          display: block;
          padding: 16px;
          color: var(--primary-text-color, #212121);
        }

        .header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
          margin-bottom: 12px;
        }

        .title {
          margin: 0;
          font-size: 1.15rem;
          font-weight: 600;
        }

        .badges {
          display: flex;
          align-items: center;
          gap: 6px;
          flex-wrap: wrap;
        }

        .badge {
          display: inline-flex;
          align-items: center;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 0.78rem;
          font-weight: 500;
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.14));
          color: var(--primary-text-color, #212121);
        }

        .badge-primary {
          background: var(--primary-color, #03a9f4);
          color: var(--text-primary-color, #ffffff);
        }

        .entries {
          display: grid;
          gap: 10px;
        }

        .entry {
          padding: 10px 12px;
          border-radius: 10px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          background: var(--secondary-background-color, rgba(127, 127, 127, 0.06));
          display: grid;
          gap: 6px;
        }

        .entry-top {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          flex-wrap: wrap;
        }

        .entry-author-wrap {
          display: flex;
          align-items: center;
          gap: 6px;
        }

        .mood {
          font-size: 1.1rem;
          line-height: 1;
        }

        .author {
          font-weight: 600;
          font-size: 0.94rem;
        }

        .time {
          font-size: 0.76rem;
          color: var(--secondary-text-color, #727272);
        }

        .message {
          margin: 0;
          font-size: 0.92rem;
          line-height: 1.4;
          white-space: pre-wrap;
          word-break: break-word;
        }

        .extras {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
        }

        .tag {
          display: inline-block;
          padding: 2px 8px;
          border-radius: 999px;
          font-size: 0.75rem;
          background: var(--card-background-color, #ffffff);
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
          color: var(--secondary-text-color, #616161);
        }

        .drawing-btn {
          padding: 0;
          border: none;
          background: transparent;
          cursor: zoom-in;
          display: inline-block;
          justify-self: start;
          border-radius: 8px;
        }

        .drawing {
          max-width: 180px;
          max-height: 110px;
          border-radius: 8px;
          border: 1px solid var(--divider-color, rgba(0, 0, 0, 0.15));
          background: #ffffff;
          display: block;
        }

        .empty {
          margin: 8px 0 4px;
          color: var(--secondary-text-color, #727272);
          font-size: 0.9rem;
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
      <ha-card>
        <div id="content"></div>
      </ha-card>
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

    root.getElementById('lightbox-close').addEventListener('click', () => this._closeLightbox());
    root.getElementById('lightbox').addEventListener('click', (e) => {
      if (e.target === e.currentTarget) {
        this._closeLightbox();
      }
    });
  }

  _render() {
    const root = this.shadowRoot;
    if (!root) return;
    if (!this._renderedShell) {
      this._renderShell();
    }

    const entityId = this._config.entity;
    const stateObj = this._hass?.states?.[entityId];
    const content = root.getElementById('content');
    content.textContent = '';
    if (!stateObj) {
      const msg = document.createElement('p');
      msg.className = 'empty';
      msg.textContent = `Entity nicht gefunden: ${entityId}`;
      content.appendChild(msg);
      return;
    }

    const attrs = stateObj.attributes || {};
    const totalCount = Number.parseInt(stateObj.state, 10);
    const countText = Number.isNaN(totalCount)
      ? String(stateObj.state ?? '0')
      : `${totalCount} ${totalCount === 1 ? 'Eintrag' : 'Einträge'}`;

    const header = document.createElement('div');
    header.className = 'header';

    const title = document.createElement('h3');
    title.className = 'title';
    title.textContent = this._config.title || attrs.title || 'Gästebuch';

    const badges = document.createElement('div');
    badges.className = 'badges';

    const countBadge = document.createElement('span');
    countBadge.className = 'badge badge-primary';
    countBadge.textContent = countText;
    badges.appendChild(countBadge);

    if (attrs.theme) {
      const themeBadge = document.createElement('span');
      themeBadge.className = 'badge';
      themeBadge.textContent = THEME_BADGES[attrs.theme] || attrs.theme;
      badges.appendChild(themeBadge);
    }

    header.appendChild(title);
    header.appendChild(badges);
    content.appendChild(header);

    const rawEntries = Array.isArray(attrs.entries) ? attrs.entries : [];
    const entries = rawEntries.slice(0, this._config.max_entries);

    if (entries.length === 0) {
      const empty = document.createElement('p');
      empty.className = 'empty';
      empty.textContent = 'Noch keine Einträge vorhanden.';
      content.appendChild(empty);
      return;
    }

    const list = document.createElement('div');
    list.className = 'entries';

    for (const entry of entries) {
      const item = document.createElement('div');
      item.className = 'entry';

      const top = document.createElement('div');
      top.className = 'entry-top';

      const authorWrap = document.createElement('div');
      authorWrap.className = 'entry-author-wrap';

      if (entry.mood) {
        const mood = document.createElement('span');
        mood.className = 'mood';
        mood.textContent = entry.mood;
        authorWrap.appendChild(mood);
      }

      const author = document.createElement('span');
      author.className = 'author';
      author.textContent = entry.author || 'Anonym';
      authorWrap.appendChild(author);

      const time = document.createElement('span');
      time.className = 'time';
      time.textContent = formatTimestamp(entry.created_at);

      top.appendChild(authorWrap);
      top.appendChild(time);
      item.appendChild(top);

      const message = document.createElement('p');
      message.className = 'message';
      message.textContent = entry.message || '';
      item.appendChild(message);

      if (entry.extra && typeof entry.extra === 'object') {
        const extraKeys = Object.keys(entry.extra).filter(
          (k) => entry.extra[k] !== null && entry.extra[k] !== undefined && String(entry.extra[k]).trim() !== ''
        );
        if (extraKeys.length > 0) {
          const extras = document.createElement('div');
          extras.className = 'extras';
          for (const key of extraKeys) {
            const tag = document.createElement('span');
            tag.className = 'tag';
            tag.textContent = `${key}: ${entry.extra[key]}`;
            extras.appendChild(tag);
          }
          item.appendChild(extras);
        }
      }

      if (isValidDrawing(entry.drawing)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'drawing-btn';
        btn.title = 'Zeichnung vergrößern';
        const img = document.createElement('img');
        img.className = 'drawing';
        img.alt = `Zeichnung von ${entry.author || 'Gast'}`;
        img.src = entry.drawing;
        btn.appendChild(img);
        btn.addEventListener('click', () => this._openLightbox(entry.drawing, entry.author));
        item.appendChild(btn);
      }

      list.appendChild(item);
    }

    content.appendChild(list);
  }
}

if (!customElements.get('guestbook-card')) {
  customElements.define('guestbook-card', GuestbookCard);
}

window.customCards = window.customCards || [];
if (!window.customCards.some((card) => card.type === 'guestbook-card')) {
  window.customCards.push({
    type: 'guestbook-card',
    name: 'Gästebuch',
    description: 'Zeigt die letzten Einträge des elektronischen Gästebuchs.',
    preview: true,
  });
}
