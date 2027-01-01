(function () {
  'use strict';

  var MAX_DRAWING_BYTES = 200 * 1024;
  var PNG_PREFIX = 'data:image/png;base64,';

  var THEMES = {
    toilet: {
      badge: '🧻 Örtliches Gästebuch',
      formHeading: 'Das stille Örtchen bittet um Feedback',
      authorPlaceholder: 'z.B. Der Thron-Besetzer / Anonymus',
      messagePlaceholder: 'Wie war die Sitzung? Lektüre, Luftqualität, philosophische Gedanken...',
      submitLabel: 'Abziehen & Verewigen 🚽',
      moods: [
        { emoji: '😌', label: 'Entspannt' },
        { emoji: '🧻', label: 'Gerettet' },
        { emoji: '📖', label: 'Lesestunde' },
        { emoji: '💨', label: 'Fix' },
        { emoji: '👑', label: 'Thron-König' },
        { emoji: '🤯', label: 'Befreit' },
        { emoji: '🕵️', label: 'Undercover' },
        { emoji: '😅', label: 'Knapp!' }
      ],
      extraFields: [
        {
          key: 'Sitzungsdauer',
          label: 'Sitzungsdauer',
          type: 'select',
          options: [
            '< 1 min (Schnellstart)',
            '2–5 min (Standard)',
            '5–15 min (Handy-Pause)',
            'Ewigkeit (Beine eingeschlafen)'
          ]
        },
        {
          key: 'Bewertung',
          label: 'Bewertung (Klopapierrollen)',
          type: 'select',
          options: [
            '🧻🧻🧻🧻🧻 (5/5 Luxus)',
            '🧻🧻🧻🧻 (4/5 Solide)',
            '🧻🧻🧻 (3/5 Okay)',
            '🧻🧻 (2/5 Luft nach oben)',
            '🧻 (1/5 Notfall)'
          ]
        },
        {
          key: 'Song',
          label: 'Welcher Song würde perfekt zu deinem aktuellen „Geschäft“ passen?',
          type: 'text',
          placeholder: 'z.B. Queen – Don’t Stop Me Now',
          maxLength: 120
        },
        {
          key: 'Akustik',
          label: 'Wie bewertest du deine Akustik?',
          type: 'select',
          options: [
            'Konzertsaal-Niveau',
            'Alle im Wohnzimmer haben es gehört',
            'Ich habe vorsorglich laut gehustet',
            'Wasserhahn auf volle Pulle gestellt',
            'Echo wie in den Alpen',
            'Leise wie ein Ninja',
            'Nachbarn haben applaudiert',
            'Verdächtig still – als wäre nichts gewesen'
          ]
        },
        {
          key: 'Vergessen',
          label: 'Hat der Gastgeber hier etwas vergessen, das du unbedingt erwähnen möchtest?',
          type: 'text',
          placeholder: 'z. B. Spinnen in der Ecke...',
          maxLength: 200
        },
        {
          key: 'Ausrede',
          label: 'Was wäre die schlechteste Ausrede, falls jetzt jemand klopft?',
          type: 'text',
          placeholder: 'z.B. „Ich telefoniere gerade mit dem Papst!“',
          maxLength: 200
        }
      ]
    },
    wedding: {
      badge: '💍 Hochzeits-Gästebuch',
      formHeading: 'Eure Glückwünsche',
      authorPlaceholder: 'Euer Name / Eure Namen',
      messagePlaceholder: 'Schreibt dem Brautpaar ein paar liebe Worte...',
      submitLabel: 'Glückwunsch senden ✨',
      moods: [
        { emoji: '🥂', label: 'Anstoßen' },
        { emoji: '💕', label: 'Verliebt' },
        { emoji: '💐', label: 'Festlich' },
        { emoji: '🥹', label: 'Gerührt' },
        { emoji: '💃', label: 'Tanzlaune' },
        { emoji: '🎉', label: 'Glücklich' }
      ],
      extraFields: [
        {
          key: 'Tischnummer / Gruppe',
          label: 'Tischnummer / Gruppe',
          type: 'text',
          placeholder: 'z.B. Tisch 4 oder Familie Braut',
          maxLength: 60
        },
        {
          key: 'Wunsch fürs Brautpaar',
          label: 'Wunsch fürs Brautpaar',
          type: 'text',
          placeholder: 'z.B. Immer ein Lächeln im Gepäck',
          maxLength: 120
        }
      ]
    },
    party: {
      badge: '🪩 Party-Gästebuch',
      formHeading: 'Verewige dich!',
      authorPlaceholder: 'Dein Party-Name',
      messagePlaceholder: 'Wie ist die Stimmung? Grüße an die Crowd!',
      submitLabel: 'Abfeiern & Posten 🚀',
      moods: [
        { emoji: '🥳', label: 'Feierlaune' },
        { emoji: '🪩', label: 'Disco' },
        { emoji: '🍹', label: 'Prost!' },
        { emoji: '🔥', label: 'Mega!' },
        { emoji: '🎶', label: 'Vibe' },
        { emoji: '🤪', label: 'Wild' }
      ],
      extraFields: [
        {
          key: 'Songwunsch',
          label: 'Songwunsch',
          type: 'text',
          placeholder: 'Welcher Track muss noch laufen?',
          maxLength: 80
        },
        {
          key: 'Drink-Level',
          label: 'Drink-Level',
          type: 'select',
          options: [
            '🥤 Nüchtern & wach',
            '🍺 Warmgelaufen',
            '🍹 In Feierlaune',
            '🍾 Legendär',
            '💧 Wasser-Pause'
          ]
        }
      ]
    }
  };

  var state = {
    theme: 'toilet',
    mood: THEMES.toilet.moods[0].emoji,
    activeMoods: THEMES.toilet.moods,
    activeExtraFields: THEMES.toilet.extraFields,
    moodsJson: '',
    extraFieldsJson: '',
    hasDrawn: false,
    isDrawing: false,
    comicIndex: -1,
    comicTimer: null
  };

  var el = {
    bgDecor: document.getElementById('bg-decor'),
    nextComicBtn: document.getElementById('next-comic-btn'),
    badge: document.getElementById('theme-badge'),
    title: document.getElementById('gb-title'),
    subtitle: document.getElementById('gb-subtitle'),
    formHeading: document.getElementById('form-heading'),
    form: document.getElementById('entry-form'),
    author: document.getElementById('author'),
    moodGroup: document.getElementById('mood-group'),
    extraFields: document.getElementById('extra-fields'),
    message: document.getElementById('message'),
    charCount: document.getElementById('char-count'),
    pad: document.getElementById('drawing-pad'),
    clearPad: document.getElementById('clear-pad'),
    status: document.getElementById('form-status'),
    submitBtn: document.getElementById('submit-btn'),
    entriesCount: document.getElementById('entries-count'),
    entriesEmpty: document.getElementById('entries-empty'),
    entriesList: document.getElementById('entries-list'),
    refreshBtn: document.getElementById('refresh-btn')
  };

  var ctx = el.pad.getContext('2d');

  function setupCanvas() {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#1f2328';
  }

  function clearCanvas() {
    ctx.clearRect(0, 0, el.pad.width, el.pad.height);
    state.hasDrawn = false;
  }

  function getCanvasPoint(evt) {
    var rect = el.pad.getBoundingClientRect();
    var scaleX = el.pad.width / rect.width;
    var scaleY = el.pad.height / rect.height;
    return {
      x: (evt.clientX - rect.left) * scaleX,
      y: (evt.clientY - rect.top) * scaleY
    };
  }

  function bindCanvasEvents() {
    el.pad.addEventListener('pointerdown', function (evt) {
      evt.preventDefault();
      el.pad.setPointerCapture(evt.pointerId);
      var pt = getCanvasPoint(evt);
      state.isDrawing = true;
      state.hasDrawn = true;
      ctx.beginPath();
      ctx.moveTo(pt.x, pt.y);
    });

    el.pad.addEventListener('pointermove', function (evt) {
      if (!state.isDrawing) {
        return;
      }
      evt.preventDefault();
      var pt = getCanvasPoint(evt);
      ctx.lineTo(pt.x, pt.y);
      ctx.stroke();
    });

    function endStroke(evt) {
      if (!state.isDrawing) {
        return;
      }
      state.isDrawing = false;
      if (el.pad.hasPointerCapture(evt.pointerId)) {
        el.pad.releasePointerCapture(evt.pointerId);
      }
    }

    el.pad.addEventListener('pointerup', endStroke);
    el.pad.addEventListener('pointercancel', endStroke);
    el.clearPad.addEventListener('click', clearCanvas);
  }

  function setStatus(text, type) {
    el.status.textContent = text || '';
    el.status.className = 'form-status' + (type ? ' is-' + type : '');
  }

  function renderMoods(moods) {
    el.moodGroup.textContent = '';
    var hasCurrent = moods.some(function (m) {
      return m.emoji === state.mood;
    });
    if (!hasCurrent) {
      state.mood = moods[0].emoji;
    }

    moods.forEach(function (item) {
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mood-btn';
      btn.setAttribute('role', 'radio');
      btn.setAttribute('aria-checked', item.emoji === state.mood ? 'true' : 'false');

      var emojiSpan = document.createElement('span');
      emojiSpan.className = 'mood-emoji';
      emojiSpan.textContent = item.emoji;

      var labelSpan = document.createElement('span');
      labelSpan.className = 'mood-text';
      labelSpan.textContent = item.label;

      btn.appendChild(emojiSpan);
      btn.appendChild(labelSpan);

      btn.addEventListener('click', function () {
        state.mood = item.emoji;
        Array.prototype.forEach.call(el.moodGroup.children, function (child) {
          child.setAttribute('aria-checked', child === btn ? 'true' : 'false');
        });
      });
      el.moodGroup.appendChild(btn);
    });
  }

  function renderExtraFields(fields) {
    el.extraFields.textContent = '';
    fields.forEach(function (field, idx) {
      var wrap = document.createElement('div');
      wrap.className = 'field';

      var id = 'extra-field-' + idx;

      if (field.type === 'radio') {
        var groupLabel = document.createElement('span');
        groupLabel.className = 'field-label';
        groupLabel.id = id + '-label';
        groupLabel.textContent = field.label;
        wrap.appendChild(groupLabel);

        var pills = document.createElement('div');
        pills.className = 'radio-pills';
        pills.setAttribute('role', 'radiogroup');
        pills.setAttribute('aria-labelledby', groupLabel.id);
        pills.dataset.extraRadioKey = field.key;

        field.options.forEach(function (optText, optIdx) {
          var optLabel = document.createElement('label');
          optLabel.className = 'pill-option';

          var radio = document.createElement('input');
          radio.type = 'radio';
          radio.name = 'extra-radio-' + idx;
          radio.value = optText;
          if (optIdx === 0) {
            radio.checked = true;
          }

          var span = document.createElement('span');
          span.textContent = optText;

          optLabel.appendChild(radio);
          optLabel.appendChild(span);
          pills.appendChild(optLabel);
        });

        wrap.appendChild(pills);
        el.extraFields.appendChild(wrap);
        return;
      }

      var label = document.createElement('label');
      label.setAttribute('for', id);
      label.textContent = field.label;
      wrap.appendChild(label);

      var control;
      if (field.type === 'select') {
        control = document.createElement('select');
        var opts = Array.isArray(field.options) ? field.options : [];
        opts.forEach(function (optText) {
          var opt = document.createElement('option');
          opt.value = String(optText);
          opt.textContent = String(optText);
          control.appendChild(opt);
        });
      } else {
        control = document.createElement('input');
        control.type = 'text';
        control.placeholder = field.placeholder ? String(field.placeholder) : '';
        if (field.maxLength) {
          control.maxLength = Number(field.maxLength);
        }
      }

      control.id = id;
      control.dataset.extraKey = field.key;
      wrap.appendChild(control);
      el.extraFields.appendChild(wrap);
    });
  }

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

  function applyTheme(themeName, forceFields, customMoods, customExtraFields) {
    var key = THEMES[themeName] ? themeName : 'toilet';
    var themeChanged = state.theme !== key;
    state.theme = key;
    document.documentElement.dataset.theme = key;

    var cfg = THEMES[key];
    el.badge.textContent = cfg.badge;
    el.formHeading.textContent = cfg.formHeading;
    el.author.placeholder = cfg.authorPlaceholder;
    el.message.placeholder = cfg.messagePlaceholder;
    el.submitBtn.textContent = cfg.submitLabel;

    var nextMoods = Array.isArray(customMoods) && customMoods.length > 0 ? customMoods : cfg.moods;
    var nextExtra = Array.isArray(customExtraFields) ? customExtraFields : cfg.extraFields;
    var nextMoodsJson = JSON.stringify(nextMoods);
    var nextExtraJson = JSON.stringify(nextExtra);

    if (themeChanged || forceFields || nextMoodsJson !== state.moodsJson) {
      state.activeMoods = nextMoods;
      state.moodsJson = nextMoodsJson;
      renderMoods(nextMoods);
    }

    if (themeChanged || forceFields || nextExtraJson !== state.extraFieldsJson) {
      state.activeExtraFields = nextExtra;
      state.extraFieldsJson = nextExtraJson;
      renderExtraFields(nextExtra);
    }

    if (themeChanged || forceFields) {
      syncToiletComics(key === 'toilet');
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
    var diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSec < 45) {
      return 'gerade eben';
    }
    if (diffSec < 3600) {
      return 'vor ' + Math.floor(diffSec / 60) + ' Min.';
    }
    if (diffSec < 86400) {
      return 'vor ' + Math.floor(diffSec / 3600) + ' Std.';
    }
    return date.toLocaleString('de-DE', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function renderEntries(entries) {
    var list = Array.isArray(entries) ? entries : [];
    el.entriesCount.textContent = String(list.length);
    el.entriesList.textContent = '';
    el.entriesEmpty.hidden = list.length > 0;

    list.forEach(function (entry) {
      var article = document.createElement('article');
      article.className = 'entry-item';

      var top = document.createElement('div');
      top.className = 'entry-top';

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

      top.appendChild(authorWrap);
      top.appendChild(timeSpan);
      article.appendChild(top);

      if (entry.extra && typeof entry.extra === 'object') {
        var keys = Object.keys(entry.extra);
        var hasTags = false;
        var tagsWrap = document.createElement('div');
        tagsWrap.className = 'entry-tags';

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
          article.appendChild(tagsWrap);
        }
      }

      var msg = document.createElement('p');
      msg.className = 'entry-message';
      msg.textContent = entry.message ? String(entry.message) : '';
      article.appendChild(msg);

      if (typeof entry.drawing === 'string' && entry.drawing.indexOf(PNG_PREFIX) === 0) {
        var img = document.createElement('img');
        img.className = 'entry-drawing';
        img.alt = 'Zeichnung von ' + (entry.author ? String(entry.author) : 'Gast');
        img.src = entry.drawing;
        article.appendChild(img);
      }

      el.entriesList.appendChild(article);
    });
  }

  function loadConfig() {
    return fetch('api/config', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Config error');
        }
        return res.json();
      })
      .then(function (cfg) {
        if (cfg.title) {
          el.title.textContent = String(cfg.title);
          document.title = String(cfg.title);
        }
        if (cfg.subtitle !== undefined) {
          el.subtitle.textContent = String(cfg.subtitle);
        }
        applyTheme(
          cfg.theme ? String(cfg.theme) : state.theme,
          false,
          Array.isArray(cfg.moods) && cfg.moods.length > 0 ? cfg.moods : null,
          Array.isArray(cfg.extra_fields) ? cfg.extra_fields : null
        );
      })
      .catch(function () {
        /* Fallback to default theme if offline/starting */
      });
  }

  function loadEntries() {
    return fetch('api/entries?limit=50', { cache: 'no-store' })
      .then(function (res) {
        if (!res.ok) {
          throw new Error('Entries error');
        }
        return res.json();
      })
      .then(function (data) {
        renderEntries(data.entries);
      })
      .catch(function () {
        /* Keep current list if transient network error */
      });
  }

  function collectExtra() {
    var extra = {};
    var inputs = el.extraFields.querySelectorAll('[data-extra-key]');
    Array.prototype.forEach.call(inputs, function (input) {
      var val = input.value.trim();
      if (val) {
        extra[input.dataset.extraKey] = val;
      }
    });
    var radioGroups = el.extraFields.querySelectorAll('[data-extra-radio-key]');
    Array.prototype.forEach.call(radioGroups, function (group) {
      var checked = group.querySelector('input[type="radio"]:checked');
      if (checked && checked.value) {
        extra[group.dataset.extraRadioKey] = checked.value;
      }
    });
    return extra;
  }

  function handleSubmit(evt) {
    evt.preventDefault();
    setStatus('', '');

    var author = el.author.value.trim();
    var message = el.message.value.trim();

    if (!author) {
      setStatus('Bitte gib deinen Namen ein.', 'error');
      el.author.focus();
      return;
    }
    if (!message) {
      setStatus('Bitte schreibe eine Nachricht.', 'error');
      el.message.focus();
      return;
    }

    var drawing = null;
    if (state.hasDrawn) {
      drawing = el.pad.toDataURL('image/png');
      if (drawing.length > MAX_DRAWING_BYTES) {
        setStatus('Die Zeichnung ist leider zu groß. Bitte vereinfachen.', 'error');
        return;
      }
    }

    var payload = {
      author: author,
      message: message,
      mood: state.mood,
      extra: collectExtra(),
      drawing: drawing,
      theme: state.theme
    };

    el.submitBtn.disabled = true;

    fetch('api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) {
          return res.json().catch(function () { return {}; }).then(function (err) {
            throw new Error(err.error || 'Speichern fehlgeschlagen.');
          });
        }
        return res.json();
      })
      .then(function () {
        el.form.reset();
        el.charCount.textContent = '0 / 1000';
        clearCanvas();
        renderExtraFields(state.activeExtraFields);
        setStatus('Danke! Dein Eintrag wurde gespeichert.', 'success');
        return loadEntries();
      })
      .catch(function (err) {
        setStatus(err.message || 'Fehler beim Senden.', 'error');
      })
      .finally(function () {
        el.submitBtn.disabled = false;
      });
  }

  function init() {
    setupCanvas();
    bindCanvasEvents();
    applyTheme('toilet', true);

    el.message.addEventListener('input', function () {
      el.charCount.textContent = el.message.value.length + ' / 1000';
    });

    el.form.addEventListener('submit', handleSubmit);
    if (el.nextComicBtn) {
      el.nextComicBtn.addEventListener('click', function () {
        showNextComic();
        if (state.comicTimer) {
          window.clearInterval(state.comicTimer);
          state.comicTimer = window.setInterval(showNextComic, 12000);
        }
      });
    }
    el.refreshBtn.addEventListener('click', function () {
      loadConfig();
      loadEntries();
    });

    loadConfig().then(loadEntries);
    window.setInterval(function () {
      loadConfig();
      loadEntries();
    }, 15000);
  }

  init();
})();
