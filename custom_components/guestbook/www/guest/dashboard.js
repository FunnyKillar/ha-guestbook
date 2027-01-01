(function () {
  'use strict';

  var PNG_PREFIX = 'data:image/png;base64,';
  var API_BASE = /\/dashboard\/$/i.test(window.location.pathname) ? '../' : '';
  var HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
  var CUSTOM_IMG_RE = /^data:image\/(png|jpeg|webp|svg\+xml);base64,/;
  var CUSTOM_SHADOWS = {
    none: 'none',
    soft: '0 4px 14px rgba(0, 0, 0, 0.07)',
    strong: '0 18px 44px rgba(0, 0, 0, 0.22)'
  };
  var CUSTOM_FONTS = {
    sans: 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    serif: 'Georgia, "Times New Roman", Times, serif',
    playful: '"Comic Sans MS", "Chalkboard SE", "Trebuchet MS", system-ui, sans-serif',
    mono: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'
  };

  var THEME_BADGES = {
    toilet: '🧻 Örtliches Gästebuch',
    wedding: '💍 Hochzeits-Gästebuch',
    party: '🪩 Party-Gästebuch'
  };

  var TILE_ERAS = [
    { id: '1980s', label: '🧱 80er Bahama-Beige' },
    { id: '1990s', label: '🧱 90er Mint-Kachel' },
    { id: '2000s', label: '🧱 2000er Glasmosaik' },
    { id: '2010s', label: '🧱 2010er Metro-Weiß' },
    { id: '2020s', label: '🧱 2020er Sage-Hexagon' }
  ];

  var VALID_TILE_ERAS = ['all', 'plain', '1980s', '1990s', '2000s', '2010s', '2020s'];

  var state = {
    theme: 'toilet',
    tileEra: 'all',
    customThemeJson: '',
    comicIndex: -1,
    comicTimer: null,
    tileEraIndex: -1,
    tileTimer: null
  };

  var el = {
    bgDecor: document.getElementById('bg-decor'),
    customHeaderImg: document.getElementById('custom-header-img'),
    nextComicBtn: document.getElementById('next-comic-btn'),
    tileEraBtn: document.getElementById('tile-era-btn'),
    badge: document.getElementById('theme-badge'),
    title: document.getElementById('gb-title'),
    subtitle: document.getElementById('gb-subtitle'),
    entriesCount: document.getElementById('entries-count'),
    wallEmpty: document.getElementById('wall-empty'),
    photoWall: document.getElementById('photo-wall')
  };

  function ensureMascotDom() {
    var mascot = el.bgDecor.querySelector('.toilet-mascot');
    if (mascot) {
      return mascot;
    }

    mascot = document.createElement('div');
    mascot.className = 'toilet-mascot';
    mascot.setAttribute('role', 'button');
    mascot.tabIndex = 0;
    mascot.title = 'Klicken für nächstes Tier';

    var layer = document.createElement('div');
    layer.className = 'toilet-comic-layer';

    mascot.appendChild(layer);

    function advance() {
      showNextComic();
      if (state.comicTimer) {
        window.clearInterval(state.comicTimer);
        state.comicTimer = window.setInterval(showNextComic, 12000);
      }
    }

    mascot.addEventListener('click', advance);
    mascot.addEventListener('keydown', function (evt) {
      if (evt.key === 'Enter' || evt.key === ' ') {
        evt.preventDefault();
        advance();
      }
    });

    el.bgDecor.appendChild(mascot);
    return mascot;
  }

  function renderComicAt(index) {
    var comics = window.TOILET_COMICS;
    if (!Array.isArray(comics) || comics.length === 0 || !el.bgDecor) {
      return;
    }
    var comic = comics[index % comics.length];
    var doc = new DOMParser().parseFromString(comic.svg, 'image/svg+xml');
    var svgNode = doc.documentElement;
    if (!svgNode || svgNode.nodeName.toLowerCase() !== 'svg') {
      return;
    }

    var mascot = ensureMascotDom();
    var layer = mascot.querySelector('.toilet-comic-layer');

    mascot.setAttribute('aria-label', comic.name + ' – Klicken für nächstes Tier');
    layer.classList.add('is-fading');
    window.setTimeout(function () {
      if (state.theme !== 'toilet') {
        return;
      }
      layer.textContent = '';
      layer.appendChild(document.importNode(svgNode, true));
      layer.classList.remove('is-fading');
    }, 200);
  }

  function showNextComic() {
    var comics = window.TOILET_COMICS;
    if (!Array.isArray(comics) || comics.length === 0) {
      return;
    }
    if (state.comicIndex < 0) {
      state.comicIndex = Math.floor(Math.random() * comics.length);
    } else {
      state.comicIndex = (state.comicIndex + 1) % comics.length;
    }
    renderComicAt(state.comicIndex);
  }

  function syncToiletComics(active) {
    if (state.comicTimer) {
      window.clearInterval(state.comicTimer);
      state.comicTimer = null;
    }
    if (!active) {
      if (el.bgDecor) {
        el.bgDecor.textContent = '';
      }
      if (el.nextComicBtn) {
        el.nextComicBtn.hidden = true;
      }
      return;
    }
    if (el.nextComicBtn) {
      el.nextComicBtn.hidden = false;
    }
    if (state.comicIndex < 0) {
      showNextComic();
    }
    state.comicTimer = window.setInterval(showNextComic, 12000);
  }

  function showNextTileEra() {
    if (state.tileEraIndex < 0) {
      state.tileEraIndex = Math.floor(Math.random() * TILE_ERAS.length);
    } else {
      state.tileEraIndex = (state.tileEraIndex + 1) % TILE_ERAS.length;
    }
    var era = TILE_ERAS[state.tileEraIndex];
    document.body.dataset.tileEra = era.id;
    if (el.tileEraBtn) {
      el.tileEraBtn.textContent = era.label;
    }
  }

  function syncTileEras(active) {
    if (state.tileTimer) {
      window.clearInterval(state.tileTimer);
      state.tileTimer = null;
    }
    if (!active || state.tileEra === 'plain') {
      delete document.body.dataset.tileEra;
      if (el.tileEraBtn) {
        el.tileEraBtn.hidden = true;
      }
      return;
    }
    if (state.tileEra === 'all') {
      if (el.tileEraBtn) {
        el.tileEraBtn.hidden = false;
      }
      if (state.tileEraIndex < 0) {
        showNextTileEra();
      } else {
        var cur = TILE_ERAS[state.tileEraIndex];
        document.body.dataset.tileEra = cur.id;
        if (el.tileEraBtn) {
          el.tileEraBtn.textContent = cur.label;
        }
      }
      state.tileTimer = window.setInterval(showNextTileEra, 20000);
      return;
    }
    document.body.dataset.tileEra = state.tileEra;
    if (el.tileEraBtn) {
      el.tileEraBtn.hidden = true;
    }
  }

  function applyTheme(themeName, tileEra) {
    var key = THEME_BADGES[themeName] ? themeName : 'toilet';
    var nextEra = VALID_TILE_ERAS.indexOf(tileEra) !== -1 ? tileEra : 'all';
    var themeChanged = state.theme !== key;
    var eraChanged = state.tileEra !== nextEra;
    state.theme = key;
    state.tileEra = nextEra;
    document.documentElement.dataset.theme = key;
    el.badge.textContent = THEME_BADGES[key];
    if (themeChanged) {
      syncToiletComics(key === 'toilet');
    }
    if (themeChanged || eraChanged) {
      syncTileEras(key === 'toilet');
    }
  }

  function formatTime(isoString) {
    if (!isoString) {
      return '';
    }
    var date = new Date(isoString);
    if (isNaN(date.getTime())) {
      return '';
    }
    return date.toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function renderWall(entries) {
    var list = Array.isArray(entries) ? entries : [];
    el.entriesCount.textContent = list.length + (list.length === 1 ? ' Eintrag' : ' Einträge');
    el.photoWall.textContent = '';
    el.wallEmpty.hidden = list.length > 0;

    list.forEach(function (entry, idx) {
      var card = document.createElement('article');
      card.className = 'polaroid-card';
      card.dataset.tilt = String(idx % 4);

      var pin = document.createElement('span');
      pin.className = 'polaroid-pin';
      pin.setAttribute('aria-hidden', 'true');
      card.appendChild(pin);

      if (typeof entry.drawing === 'string' && entry.drawing.indexOf(PNG_PREFIX) === 0) {
        var frame = document.createElement('div');
        frame.className = 'polaroid-frame';
        var img = document.createElement('img');
        img.className = 'polaroid-drawing';
        img.alt = 'Zeichnung von ' + (entry.author ? String(entry.author) : 'Gast');
        img.src = entry.drawing;
        frame.appendChild(img);
        card.appendChild(frame);
      }

      var header = document.createElement('div');
      header.className = 'polaroid-header';

      var authorWrap = document.createElement('div');
      authorWrap.className = 'entry-author-wrap';

      if (entry.mood) {
        var moodSpan = document.createElement('span');
        moodSpan.className = 'entry-mood';
        moodSpan.textContent = String(entry.mood);
        authorWrap.appendChild(moodSpan);
      }

      var authorSpan = document.createElement('span');
      authorSpan.className = 'entry-author';
      authorSpan.textContent = entry.author ? String(entry.author) : 'Anonym';
      authorWrap.appendChild(authorSpan);

      var timeSpan = document.createElement('span');
      timeSpan.className = 'entry-time';
      timeSpan.textContent = formatTime(entry.created_at);

      header.appendChild(authorWrap);
      header.appendChild(timeSpan);
      card.appendChild(header);

      var msg = document.createElement('p');
      msg.className = 'polaroid-message';
      msg.textContent = entry.message ? String(entry.message) : '';
      card.appendChild(msg);

      if (entry.extra && typeof entry.extra === 'object') {
        var keys = Object.keys(entry.extra);
        var tagsWrap = document.createElement('div');
        tagsWrap.className = 'entry-tags';
        var hasTags = false;

        keys.forEach(function (k) {
          var val = entry.extra[k];
          if (val !== null && val !== undefined && String(val).trim() !== '') {
            hasTags = true;
            var tag = document.createElement('span');
            tag.className = 'entry-tag';
            tag.textContent = k + ': ' + String(val);
            tagsWrap.appendChild(tag);
          }
        });

        if (hasTags) {
          card.appendChild(tagsWrap);
        }
      }

      el.photoWall.appendChild(card);
    });
  }

  function hexToRgba(hex, alpha) {
    var r = parseInt(hex.slice(1, 3), 16);
    var g = parseInt(hex.slice(3, 5), 16);
    var b = parseInt(hex.slice(5, 7), 16);
    return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
  }

  function applyCustomTheme(customTheme) {
    var ct = customTheme && typeof customTheme === 'object' ? customTheme : {};
    var nextJson = JSON.stringify(ct);
    if (nextJson === state.customThemeJson) {
      return;
    }
    state.customThemeJson = nextJson;

    var root = document.documentElement;
    if (typeof ct.bg_color === 'string' && HEX_COLOR_RE.test(ct.bg_color)) {
      root.style.setProperty('--bg', ct.bg_color);
      document.body.style.backgroundColor = ct.bg_color;
    } else {
      root.style.removeProperty('--bg');
      document.body.style.backgroundColor = '';
    }

    var opacity = typeof ct.bg_opacity === 'number' && ct.bg_opacity >= 0.5 && ct.bg_opacity <= 1.0
      ? ct.bg_opacity
      : null;

    if (typeof ct.card_color === 'string' && HEX_COLOR_RE.test(ct.card_color)) {
      root.style.setProperty(
        '--surface',
        opacity !== null && opacity < 1 ? hexToRgba(ct.card_color, opacity) : ct.card_color
      );
      var altColor = typeof ct.bg_color === 'string' && HEX_COLOR_RE.test(ct.bg_color)
        ? ct.bg_color
        : ct.card_color;
      root.style.setProperty('--surface-alt', altColor);
    } else if (opacity !== null && opacity < 1 && typeof ct.bg_image === 'string' && CUSTOM_IMG_RE.test(ct.bg_image)) {
      root.style.setProperty('--surface', 'rgba(255, 255, 255, ' + opacity + ')');
      root.style.removeProperty('--surface-alt');
    } else {
      root.style.removeProperty('--surface');
      root.style.removeProperty('--surface-alt');
    }

    if (typeof ct.accent_color === 'string' && HEX_COLOR_RE.test(ct.accent_color)) {
      root.style.setProperty('--accent', ct.accent_color);
      root.style.setProperty('--accent-soft', hexToRgba(ct.accent_color, 0.16));
    } else {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-soft');
    }

    if (typeof ct.text_color === 'string' && HEX_COLOR_RE.test(ct.text_color)) {
      root.style.setProperty('--text', ct.text_color);
    } else {
      root.style.removeProperty('--text');
    }

    if (typeof ct.muted_color === 'string' && HEX_COLOR_RE.test(ct.muted_color)) {
      root.style.setProperty('--text-muted', ct.muted_color);
    } else {
      root.style.removeProperty('--text-muted');
    }

    if (typeof ct.border_color === 'string' && HEX_COLOR_RE.test(ct.border_color)) {
      root.style.setProperty('--border', ct.border_color);
    } else {
      root.style.removeProperty('--border');
    }

    if (typeof ct.card_radius === 'number' && ct.card_radius >= 0 && ct.card_radius <= 32) {
      root.style.setProperty('--radius', Math.round(ct.card_radius) + 'px');
    } else {
      root.style.removeProperty('--radius');
    }

    if (ct.card_border_style && ct.card_border_style !== 'default') {
      root.setAttribute('data-card-border', ct.card_border_style);
    } else {
      root.removeAttribute('data-card-border');
    }

    if (ct.shadow_strength && CUSTOM_SHADOWS[ct.shadow_strength]) {
      root.style.setProperty('--shadow', CUSTOM_SHADOWS[ct.shadow_strength]);
    } else {
      root.style.removeProperty('--shadow');
    }

    var fontVal = ct.font_style && CUSTOM_FONTS[ct.font_style] ? CUSTOM_FONTS[ct.font_style] : '';
    if (fontVal) {
      root.style.setProperty('--font-sans', fontVal);
      root.style.setProperty('--font-display', fontVal);
    } else {
      root.style.removeProperty('--font-sans');
      root.style.removeProperty('--font-display');
    }

    if (typeof ct.bg_image === 'string' && CUSTOM_IMG_RE.test(ct.bg_image)) {
      document.body.style.backgroundImage = 'url("' + ct.bg_image + '")';
      document.body.classList.add('has-custom-bg');
      if (ct.bg_image_fit) {
        document.body.dataset.bgFit = ct.bg_image_fit;
      } else {
        delete document.body.dataset.bgFit;
      }
    } else {
      document.body.style.backgroundImage = '';
      document.body.classList.remove('has-custom-bg');
      delete document.body.dataset.bgFit;
    }

    if (el.customHeaderImg) {
      if (typeof ct.header_image === 'string' && CUSTOM_IMG_RE.test(ct.header_image)) {
        el.customHeaderImg.src = ct.header_image;
        el.customHeaderImg.hidden = false;
      } else {
        el.customHeaderImg.removeAttribute('src');
        el.customHeaderImg.hidden = true;
      }
    }
  }

  function loadConfig() {
    return fetch(API_BASE + 'api/config', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Config error');
        }
        return res.json();
      })
      .then(function (cfg) {
        if (cfg.title) {
          el.title.textContent = String(cfg.title);
          document.title = String(cfg.title) + ' – Fotowand';
        }
        if (cfg.subtitle !== undefined) {
          el.subtitle.textContent = String(cfg.subtitle);
        }
        if (cfg.theme || cfg.tile_era) {
          applyTheme(
            cfg.theme ? String(cfg.theme) : state.theme,
            cfg.tile_era ? String(cfg.tile_era) : 'all'
          );
        }
        applyCustomTheme(cfg.custom_theme);
      })
      .catch(function () {
        /* Keep current theme on transient error */
      });
  }

  function loadEntries() {
    return fetch(API_BASE + 'api/entries?limit=50', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Entries error');
        }
        return res.json();
      })
      .then(function (data) {
        renderWall(data.entries);
      })
      .catch(function () {
        /* Keep current wall on transient error */
      });
  }

  function init() {
    syncToiletComics(true);
    syncTileEras(true);

    if (el.tileEraBtn) {
      el.tileEraBtn.addEventListener('click', function () {
        showNextTileEra();
        if (state.tileTimer) {
          window.clearInterval(state.tileTimer);
          state.tileTimer = window.setInterval(showNextTileEra, 20000);
        }
      });
    }

    if (el.nextComicBtn) {
      el.nextComicBtn.addEventListener('click', function () {
        showNextComic();
        if (state.comicTimer) {
          window.clearInterval(state.comicTimer);
          state.comicTimer = window.setInterval(showNextComic, 12000);
        }
      });
    }

    loadConfig().then(loadEntries);
    window.setInterval(function () {
      loadConfig();
      loadEntries();
    }, 10000);
  }

  init();
})();
