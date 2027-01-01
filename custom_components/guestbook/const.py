"""Constants for the Guestbook integration."""

from __future__ import annotations

from typing import Any

DOMAIN = "guestbook"
PLATFORMS = ["sensor"]

THEMES = ("toilet", "wedding", "party")
DEFAULT_THEME = "toilet"

MIN_PORT = 60000
MAX_PORT = 65535
DEFAULT_PORTS: dict[str, int] = {
    "toilet": 60001,
    "wedding": 60002,
    "party": 60003,
}
DEFAULT_PORT = DEFAULT_PORTS[DEFAULT_THEME]

DEFAULT_TITLE = "Gästebuch"
DEFAULT_SUBTITLE = "Hinterlasse eine Nachricht!"
DEFAULT_TITLES: dict[str, str] = {
    "toilet": "Klo-Gästebuch",
    "wedding": "Hochzeits-Gästebuch",
    "party": "Party-Gästebuch",
}

CONF_PORT = "port"
CONF_TITLE = "title"
CONF_SUBTITLE = "subtitle"
CONF_THEME = "theme"
CONF_ENABLED = "enabled"
CONF_TILE_ERA = "tile_era"
CONF_TILE_ERA_ON_FORM = "tile_era_on_form"
CONF_MOODS = "moods"
CONF_MOOD_GROUPS = "mood_groups"
CONF_EXTRA_FIELDS = "extra_fields"
CONF_CUSTOM_THEME = "custom_theme"

TILE_ERAS = ("all", "plain", "1980s", "1990s", "2000s", "2010s", "2020s")
DEFAULT_TILE_ERA = "all"
CUSTOM_THEME_FONTS = ("default", "sans", "serif", "playful", "mono")
CUSTOM_THEME_BORDER_STYLES = ("default", "solid", "dashed", "none")
CUSTOM_THEME_SHADOWS = ("default", "none", "soft", "strong")
CUSTOM_THEME_BG_FITS = ("cover", "contain", "repeat")
MAX_THEME_IMAGE_BYTES = 1_500_000

DEFAULT_MOOD_GROUPS: dict[str, list[str]] = {
    "toilet": ["Vor dem Kacken", "Nach dem Kacken"],
    "wedding": [],
    "party": [],
}

DEFAULT_MOODS: dict[str, list[dict[str, str]]] = {
    "toilet": [
        {"emoji": "😍", "label": "Begeistert"},
        {"emoji": "😁", "label": "Super"},
        {"emoji": "😊", "label": "Gut"},
        {"emoji": "🤔", "label": "Nachdenklich"},
        {"emoji": "😐", "label": "Neutral"},
        {"emoji": "😒", "label": "Genervt"},
        {"emoji": "😢", "label": "Traurig"},
    ],
    "wedding": [
        {"emoji": "🥂", "label": "Anstoßen"},
        {"emoji": "💕", "label": "Verliebt"},
        {"emoji": "💐", "label": "Festlich"},
        {"emoji": "🥹", "label": "Gerührt"},
        {"emoji": "💃", "label": "Tanzlaune"},
        {"emoji": "🎉", "label": "Glücklich"},
    ],
    "party": [
        {"emoji": "🥳", "label": "Feierlaune"},
        {"emoji": "🪩", "label": "Disco"},
        {"emoji": "🍹", "label": "Prost!"},
        {"emoji": "🔥", "label": "Mega!"},
        {"emoji": "🎶", "label": "Vibe"},
        {"emoji": "🤪", "label": "Wild"},
    ],
}

DEFAULT_EXTRA_FIELDS: dict[str, list[dict[str, Any]]] = {
    "toilet": [
        {
            "key": "Sitzungsdauer",
            "label": "Sitzungsdauer",
            "type": "select",
            "placeholder": "",
            "options": [
                "< 1 min (Schnellstart)",
                "2–5 min (Standard)",
                "5–15 min (Handy-Pause)",
                "Ewigkeit (Beine eingeschlafen)",
            ],
            "maxLength": 120,
        },
        {
            "key": "Hygiene",
            "label": "⛑️ Hygiene",
            "type": "rating",
            "placeholder": "",
            "options": ["1", "2", "3", "4", "5"],
            "maxLength": 10,
        },
        {
            "key": "Wasserkomfort",
            "label": "😌 Wasserkomfort",
            "type": "rating",
            "placeholder": "",
            "options": ["1", "2", "3", "4", "5"],
            "maxLength": 10,
        },
        {
            "key": "Sauberkeit",
            "label": "🛡️ Sauberkeit",
            "type": "rating",
            "placeholder": "",
            "options": ["1", "2", "3", "4", "5"],
            "maxLength": 10,
        },
        {
            "key": "Toilettenpapier",
            "label": "🧻 Toilettenpapier",
            "type": "rating",
            "placeholder": "",
            "options": ["1", "2", "3", "4", "5"],
            "maxLength": 10,
        },
        {
            "key": "Gerüche",
            "label": "💨 Gerüche",
            "type": "rating",
            "placeholder": "",
            "options": ["1", "2", "3", "4", "5"],
            "maxLength": 10,
        },
        {
            "key": "Beleuchtung",
            "label": "⚡ Beleuchtung",
            "type": "rating",
            "placeholder": "",
            "options": ["1", "2", "3", "4", "5"],
            "maxLength": 10,
        },
        {
            "key": "Song",
            "label": "Welcher Song würde perfekt zu deinem aktuellen „Geschäft“ passen?",
            "type": "text",
            "placeholder": "z.B. Queen – Don’t Stop Me Now",
            "options": [],
            "maxLength": 120,
        },
        {
            "key": "Akustik",
            "label": "Wie bewertest du deine Akustik?",
            "type": "select",
            "placeholder": "",
            "options": [
                "Konzertsaal-Niveau",
                "Alle im Wohnzimmer haben es gehört",
                "Ich habe vorsorglich laut gehustet",
                "Wasserhahn auf volle Pulle gestellt",
                "Echo wie in den Alpen",
                "Leise wie ein Ninja",
                "Nachbarn haben applaudiert",
                "Verdächtig still – als wäre nichts gewesen",
            ],
            "maxLength": 120,
        },
        {
            "key": "Vergessen",
            "label": "Hat der Gastgeber hier etwas vergessen, das du unbedingt erwähnen möchtest?",
            "type": "text",
            "placeholder": "z. B. Spinnen in der Ecke...",
            "options": [],
            "maxLength": 200,
        },
        {
            "key": "Ausrede",
            "label": "Was wäre die schlechteste Ausrede, falls jetzt jemand klopft?",
            "type": "text",
            "placeholder": "z.B. „Ich telefoniere gerade mit dem Papst!“",
            "options": [],
            "maxLength": 200,
        },
    ],
    "wedding": [
        {
            "key": "Tischnummer / Gruppe",
            "label": "Tischnummer / Gruppe",
            "type": "text",
            "placeholder": "z.B. Tisch 4 oder Familie Braut",
            "options": [],
            "maxLength": 60,
        },
        {
            "key": "Wunsch fürs Brautpaar",
            "label": "Wunsch fürs Brautpaar",
            "type": "text",
            "placeholder": "z.B. Immer ein Lächeln im Gepäck",
            "options": [],
            "maxLength": 120,
        },
    ],
    "party": [
        {
            "key": "Songwunsch",
            "label": "Songwunsch",
            "type": "text",
            "placeholder": "Welcher Track muss noch laufen?",
            "options": [],
            "maxLength": 80,
        },
        {
            "key": "Drink-Level",
            "label": "Drink-Level",
            "type": "select",
            "placeholder": "",
            "options": [
                "🥤 Nüchtern & wach",
                "🍺 Warmgelaufen",
                "🍹 In Feierlaune",
                "🍾 Legendär",
                "💧 Wasser-Pause",
            ],
            "maxLength": 120,
        },
    ],
}

MAX_TITLE_LEN = 100
MAX_SUBTITLE_LEN = 200
MAX_AUTHOR_LEN = 60
MAX_MESSAGE_LEN = 1000
MAX_MOOD_LEN = 64
MAX_DRAWING_BYTES = 200 * 1024
DRAWING_PREFIX = "data:image/png;base64,"
MAX_EXTRA_ITEMS = 16
MAX_EXTRA_KEY_LEN = 40
MAX_EXTRA_VAL_LEN = 250

STORAGE_KEY = f"{DOMAIN}.data"
STORAGE_VERSION = 1

STATIC_URL_PATH = "/guestbook_static"
PANEL_URL_PATH = "guestbook-admin"
PANEL_TITLE = "Gästebuch"
PANEL_ICON = "mdi:book-open-page-variant"

SIGNAL_ENTRIES_UPDATED = f"{DOMAIN}_entries_updated"
