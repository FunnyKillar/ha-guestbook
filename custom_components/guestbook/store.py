"""Async SQLite persistence and validation for the Guestbook integration."""

from __future__ import annotations

import asyncio
import base64
import binascii
from copy import deepcopy
from datetime import datetime, timezone
import json
from pathlib import Path
import re
import sqlite3
from typing import Any
import uuid

from .const import (
    CONF_CUSTOM_THEME,
    CONF_ENABLED,
    CONF_EXTRA_FIELDS,
    CONF_MOODS,
    CONF_MOOD_GROUPS,
    CONF_PORT,
    CONF_SUBTITLE,
    CONF_THEME,
    CONF_TILE_ERA,
    CONF_TILE_ERA_ON_FORM,
    CONF_TITLE,
    CUSTOM_THEME_BG_FITS,
    CUSTOM_THEME_BORDER_STYLES,
    CUSTOM_THEME_FONTS,
    CUSTOM_THEME_SHADOWS,
    DEFAULT_EXTRA_FIELDS,
    DEFAULT_MOODS,
    DEFAULT_MOOD_GROUPS,
    DEFAULT_PORTS,
    DEFAULT_SUBTITLE,
    DEFAULT_THEME,
    DEFAULT_TILE_ERA,
    DEFAULT_TITLES,
    DOMAIN,
    DRAWING_PREFIX,
    MAX_AUTHOR_LEN,
    MAX_DRAWING_BYTES,
    MAX_EXTRA_ITEMS,
    MAX_EXTRA_KEY_LEN,
    MAX_EXTRA_VAL_LEN,
    MAX_MESSAGE_LEN,
    MAX_MOOD_LEN,
    MAX_PORT,
    MAX_SUBTITLE_LEN,
    MAX_THEME_IMAGE_BYTES,
    MAX_TITLE_LEN,
    MIN_PORT,
    STORAGE_VERSION,
    THEMES,
    TILE_ERAS,
)


def _sanitize_text(
    value: Any,
    field: str,
    max_len: int,
    *,
    required: bool = False,
) -> str:
    """Validate and clean a text field."""
    if value is None:
        if required:
            raise ValueError(f"{field} is required")
        return ""
    if not isinstance(value, str):
        raise ValueError(f"{field} must be a string")
    cleaned = value.replace("\x00", "").strip()
    if required and not cleaned:
        raise ValueError(f"{field} must not be empty")
    if len(cleaned) > max_len:
        raise ValueError(f"{field} exceeds maximum length of {max_len}")
    return cleaned


def _validate_theme(value: Any) -> str:
    """Validate that theme is one of the allowed theme names."""
    if not isinstance(value, str) or value not in THEMES:
        raise ValueError(f"theme must be one of {THEMES}")
    return value


def _validate_tile_era(value: Any) -> str:
    """Validate that tile_era is one of the allowed Dashboard tile eras."""
    if not isinstance(value, str) or value not in TILE_ERAS:
        raise ValueError(f"tile_era must be one of {TILE_ERAS}")
    return value


def _validate_moods(value: Any) -> list[dict[str, str]]:
    """Validate a list of 1..20 mood items ({emoji, label})."""
    if not isinstance(value, list) or not (1 <= len(value) <= 20):
        raise ValueError("moods must be a list of 1 to 20 items")
    cleaned: list[dict[str, str]] = []
    for item in value:
        if not isinstance(item, dict):
            raise ValueError("each mood must be an object")
        emoji = _sanitize_text(item.get("emoji"), "mood.emoji", MAX_MOOD_LEN, required=True)
        label = _sanitize_text(item.get("label"), "mood.label", 40, required=True)
        cleaned.append({"emoji": emoji, "label": label})
    return cleaned


def _validate_mood_groups(value: Any) -> list[str]:
    """Validate 0..2 mood group headings (max 40 chars each)."""
    if not isinstance(value, list) or len(value) > 2:
        raise ValueError("mood_groups must be a list of 0 to 2 strings")
    return [
        _sanitize_text(item, "mood_groups[]", 40, required=True)
        for item in value
    ]


_HEX_COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
_THEME_IMAGE_PREFIX_RE = re.compile(
    r"^data:image/(png|jpeg|webp|svg\+xml);base64,"
)


def _validate_custom_theme(value: Any) -> dict[str, Any]:
    """Validate per-guestbook custom theme overrides."""
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("custom_theme must be a dict")

    cleaned: dict[str, Any] = {}
    for color_key in (
        "bg_color",
        "card_color",
        "accent_color",
        "text_color",
        "muted_color",
        "border_color",
    ):
        raw_color = value.get(color_key)
        if raw_color is None or raw_color == "":
            continue
        if not isinstance(raw_color, str) or not _HEX_COLOR_RE.match(raw_color.strip()):
            raise ValueError(f"custom_theme.{color_key} must be a 6-digit hex color (#rrggbb)")
        cleaned[color_key] = raw_color.strip().lower()

    if "font_style" in value and value["font_style"] not in (None, ""):
        font_style = value["font_style"]
        if not isinstance(font_style, str) or font_style not in CUSTOM_THEME_FONTS:
            raise ValueError(f"custom_theme.font_style must be one of {CUSTOM_THEME_FONTS}")
        cleaned["font_style"] = font_style

    if "card_radius" in value and value["card_radius"] is not None:
        raw_radius = value["card_radius"]
        if isinstance(raw_radius, bool) or not isinstance(raw_radius, (int, float)):
            raise ValueError("custom_theme.card_radius must be an integer between 0 and 32")
        radius = int(round(float(raw_radius)))
        if radius < 0 or radius > 32:
            raise ValueError("custom_theme.card_radius must be between 0 and 32")
        cleaned["card_radius"] = radius

    if "card_border_style" in value and value["card_border_style"] not in (None, ""):
        border_style = value["card_border_style"]
        if not isinstance(border_style, str) or border_style not in CUSTOM_THEME_BORDER_STYLES:
            raise ValueError(
                f"custom_theme.card_border_style must be one of {CUSTOM_THEME_BORDER_STYLES}"
            )
        cleaned["card_border_style"] = border_style

    if "shadow_strength" in value and value["shadow_strength"] not in (None, ""):
        shadow_strength = value["shadow_strength"]
        if not isinstance(shadow_strength, str) or shadow_strength not in CUSTOM_THEME_SHADOWS:
            raise ValueError(
                f"custom_theme.shadow_strength must be one of {CUSTOM_THEME_SHADOWS}"
            )
        cleaned["shadow_strength"] = shadow_strength

    if "bg_image_fit" in value and value["bg_image_fit"] not in (None, ""):
        bg_fit = value["bg_image_fit"]
        if not isinstance(bg_fit, str) or bg_fit not in CUSTOM_THEME_BG_FITS:
            raise ValueError(
                f"custom_theme.bg_image_fit must be one of {CUSTOM_THEME_BG_FITS}"
            )
        cleaned["bg_image_fit"] = bg_fit

    if "bg_opacity" in value and value["bg_opacity"] is not None:
        raw_opacity = value["bg_opacity"]
        if isinstance(raw_opacity, bool) or not isinstance(raw_opacity, (int, float)):
            raise ValueError("custom_theme.bg_opacity must be a number between 0.5 and 1.0")
        opacity = float(raw_opacity)
        if opacity < 0.5 or opacity > 1.0:
            raise ValueError("custom_theme.bg_opacity must be between 0.5 and 1.0")
        cleaned["bg_opacity"] = round(opacity, 3)

    for img_key in ("bg_image", "header_image"):
        raw_img = value.get(img_key)
        if raw_img is None or raw_img == "":
            continue
        if not isinstance(raw_img, str):
            raise ValueError(f"custom_theme.{img_key} must be a string")
        match = _THEME_IMAGE_PREFIX_RE.match(raw_img)
        if not match:
            raise ValueError(
                f"custom_theme.{img_key} must be a base64 image data-URL (png, jpeg, webp, or svg+xml)"
            )
        if len(raw_img.encode("utf-8")) > MAX_THEME_IMAGE_BYTES:
            raise ValueError(f"custom_theme.{img_key} exceeds 1.5MB limit")
        b64_payload = raw_img[match.end() :]
        if not b64_payload:
            raise ValueError(f"custom_theme.{img_key} contains empty base64 payload")
        try:
            base64.b64decode(b64_payload, validate=True)
        except (binascii.Error, ValueError) as err:
            raise ValueError(f"custom_theme.{img_key} contains invalid base64 data") from err
        cleaned[img_key] = raw_img

    return cleaned


def _validate_extra_fields(value: Any) -> list[dict[str, Any]]:
    """Validate a list of 0..12 configurable form fields."""
    if not isinstance(value, list) or len(value) > MAX_EXTRA_ITEMS:
        raise ValueError(f"extra_fields must be a list of at most {MAX_EXTRA_ITEMS} items")
    cleaned: list[dict[str, Any]] = []
    for item in value:
        if not isinstance(item, dict):
            raise ValueError("each extra_field must be an object")
        raw_key = item.get("key") or item.get("label")
        key = _sanitize_text(raw_key, "extra_field.key", MAX_EXTRA_KEY_LEN, required=True)
        raw_label = item.get("label") or key
        label = _sanitize_text(raw_label, "extra_field.label", 160, required=True)
        ftype = item.get("type", "text")
        if ftype not in ("text", "select", "rating"):
            raise ValueError("extra_field.type must be 'text', 'select', or 'rating'")
        placeholder = _sanitize_text(item.get("placeholder", ""), "extra_field.placeholder", 200)
        raw_opts = item.get("options") or []
        if not isinstance(raw_opts, list):
            raise ValueError("extra_field.options must be a list")
        options = [
            _sanitize_text(opt, "extra_field.option", 120, required=True)
            for opt in raw_opts[:30]
        ]
        if ftype == "select" and not options:
            raise ValueError("select extra_field requires at least one option")
        if ftype == "rating" and not options:
            options = ["1", "2", "3", "4", "5"]
        raw_max = item.get("maxLength", 200)
        if isinstance(raw_max, bool) or not isinstance(raw_max, int) or raw_max < 1:
            max_len = 200
        else:
            max_len = min(raw_max, MAX_EXTRA_VAL_LEN)
        cleaned.append(
            {
                "key": key,
                "label": label,
                "type": ftype,
                "placeholder": placeholder,
                "options": options if ftype in ("select", "rating") else [],
                "maxLength": max_len,
            }
        )
    return cleaned


def _validate_port(value: Any) -> int:
    """Validate that port is an integer in the 60000-65535 range."""
    if isinstance(value, bool) or not isinstance(value, int):
        try:
            if isinstance(value, bool):
                raise ValueError
            value = int(value)
        except (TypeError, ValueError) as err:
            raise ValueError(
                f"port must be an integer between {MIN_PORT} and {MAX_PORT}"
            ) from err
    if value < MIN_PORT or value > MAX_PORT:
        raise ValueError(f"port must be between {MIN_PORT} and {MAX_PORT}")
    return value


def _validate_drawing(value: Any) -> str | None:
    """Validate an optional base64 PNG data-URL up to 200KB."""
    if value is None or value == "":
        return None
    if not isinstance(value, str):
        raise ValueError("drawing must be a string")
    if not value.startswith(DRAWING_PREFIX):
        raise ValueError(f"drawing must start with {DRAWING_PREFIX}")
    if len(value.encode("utf-8")) > MAX_DRAWING_BYTES:
        raise ValueError("drawing exceeds 200KB limit")
    b64_payload = value[len(DRAWING_PREFIX) :]
    if not b64_payload:
        raise ValueError("drawing contains empty base64 payload")
    try:
        base64.b64decode(b64_payload, validate=True)
    except (binascii.Error, ValueError) as err:
        raise ValueError("drawing contains invalid base64 data") from err
    return value


def _validate_extra(value: Any) -> dict[str, str]:
    """Sanitize optional extra key-value metadata."""
    if value is None:
        return {}
    if not isinstance(value, dict):
        raise ValueError("extra must be a dict")
    if len(value) > MAX_EXTRA_ITEMS:
        raise ValueError(f"extra may contain at most {MAX_EXTRA_ITEMS} items")
    sanitized: dict[str, str] = {}
    for raw_key, raw_val in value.items():
        key = str(raw_key).replace("\x00", "").strip()[:MAX_EXTRA_KEY_LEN]
        if not key:
            continue
        val = (
            ""
            if raw_val is None
            else str(raw_val).replace("\x00", "").strip()[:MAX_EXTRA_VAL_LEN]
        )
        sanitized[key] = val
    return sanitized


def _open_db(db_path: Path) -> sqlite3.Connection:
    """Open SQLite connection with WAL mode and ensure schema exists."""
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA synchronous=NORMAL;")
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS config (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS entries (
            id TEXT PRIMARY KEY,
            author TEXT NOT NULL,
            message TEXT NOT NULL,
            mood TEXT NOT NULL,
            drawing TEXT,
            extra_json TEXT NOT NULL,
            theme TEXT NOT NULL,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.commit()
    return conn


def _db_load(db_path: Path) -> tuple[dict[str, Any], list[dict[str, Any]], bool]:
    """Load config and entries from SQLite. Returns (raw_cfg, entries, is_empty)."""
    conn = _open_db(db_path)
    try:
        cfg_rows = conn.execute("SELECT key, value FROM config").fetchall()
        entry_rows = conn.execute(
            """
            SELECT id, author, message, mood, drawing, extra_json, theme, created_at
            FROM entries
            ORDER BY created_at DESC, rowid DESC
            """
        ).fetchall()
    finally:
        conn.close()

    is_empty = len(cfg_rows) == 0 and len(entry_rows) == 0
    raw_cfg: dict[str, Any] = {}
    for key, val in cfg_rows:
        try:
            raw_cfg[key] = json.loads(val)
        except json.JSONDecodeError:
            raw_cfg[key] = val

    entries: list[dict[str, Any]] = []
    for row in entry_rows:
        try:
            extra = json.loads(row[5]) if row[5] else {}
        except json.JSONDecodeError:
            extra = {}
        entries.append(
            {
                "id": row[0],
                "author": row[1],
                "message": row[2],
                "mood": row[3],
                "drawing": row[4],
                "extra": extra if isinstance(extra, dict) else {},
                "theme": row[6],
                "created_at": row[7],
            }
        )
    return raw_cfg, entries, is_empty


def _db_save_config(db_path: Path, cfg: dict[str, Any]) -> None:
    """Persist config key-value pairs into SQLite."""
    conn = _open_db(db_path)
    try:
        with conn:
            for key, val in cfg.items():
                conn.execute(
                    """
                    INSERT INTO config (key, value) VALUES (?, ?)
                    ON CONFLICT(key) DO UPDATE SET value = excluded.value
                    """,
                    (key, json.dumps(val, ensure_ascii=False)),
                )
    finally:
        conn.close()


def _db_insert_entry(db_path: Path, entry: dict[str, Any]) -> None:
    """Insert one guestbook entry into SQLite."""
    conn = _open_db(db_path)
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO entries (
                    id, author, message, mood, drawing, extra_json, theme, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    entry["id"],
                    entry["author"],
                    entry["message"],
                    entry["mood"],
                    entry["drawing"],
                    json.dumps(entry["extra"], ensure_ascii=False),
                    entry["theme"],
                    entry["created_at"],
                ),
            )
    finally:
        conn.close()


def _db_insert_entries_bulk(db_path: Path, entries: list[dict[str, Any]]) -> None:
    """Insert multiple entries during legacy migration."""
    conn = _open_db(db_path)
    try:
        with conn:
            for entry in entries:
                conn.execute(
                    """
                    INSERT OR IGNORE INTO entries (
                        id, author, message, mood, drawing, extra_json, theme, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        entry["id"],
                        entry["author"],
                        entry["message"],
                        entry["mood"],
                        entry["drawing"],
                        json.dumps(entry.get("extra", {}), ensure_ascii=False),
                        entry["theme"],
                        entry["created_at"],
                    ),
                )
    finally:
        conn.close()


def _db_delete_entry(db_path: Path, entry_id: str) -> bool:
    """Delete an entry by ID from SQLite. Returns True if a row was deleted."""
    conn = _open_db(db_path)
    try:
        with conn:
            cur = conn.execute("DELETE FROM entries WHERE id = ?", (entry_id,))
            return cur.rowcount > 0
    finally:
        conn.close()


def _db_clear_entries(db_path: Path) -> None:
    """Delete all entries from SQLite without touching config."""
    conn = _open_db(db_path)
    try:
        with conn:
            conn.execute("DELETE FROM entries")
    finally:
        conn.close()


class GuestbookStore:
    """Task-safe async SQLite store for a single theme's Guestbook DB."""

    def __init__(
        self,
        hass: Any = None,
        file_path: str | Path | None = None,
        theme: str = DEFAULT_THEME,
        default_config: dict[str, Any] | None = None,
    ) -> None:
        if hass is None and file_path is None:
            raise ValueError("Either hass or file_path must be provided")

        self.theme = _validate_theme(theme)
        self._hass = hass
        if hass is not None:
            self._db_path = Path(hass.config.path("guestbook")) / f"{self.theme}.db"
        else:
            self._db_path = Path(file_path)  # type: ignore[arg-type]

        defaults = default_config or {}
        raw_port = defaults.get(CONF_PORT, DEFAULT_PORTS[self.theme])
        self._default_config: dict[str, Any] = {
            CONF_ENABLED: bool(defaults.get(CONF_ENABLED, False)),
            CONF_PORT: _validate_port(raw_port),
            CONF_TITLE: _sanitize_text(
                defaults.get(CONF_TITLE, DEFAULT_TITLES[self.theme]),
                CONF_TITLE,
                MAX_TITLE_LEN,
                required=True,
            ),
            CONF_SUBTITLE: _sanitize_text(
                defaults.get(CONF_SUBTITLE, DEFAULT_SUBTITLE),
                CONF_SUBTITLE,
                MAX_SUBTITLE_LEN,
            ),
            CONF_THEME: self.theme,
            CONF_TILE_ERA: _validate_tile_era(
                defaults.get(CONF_TILE_ERA, DEFAULT_TILE_ERA)
            ),
            CONF_TILE_ERA_ON_FORM: bool(defaults.get(CONF_TILE_ERA_ON_FORM, False)),
            CONF_MOODS: _validate_moods(
                defaults.get(CONF_MOODS, deepcopy(DEFAULT_MOODS[self.theme]))
            ),
            CONF_MOOD_GROUPS: _validate_mood_groups(
                defaults.get(
                    CONF_MOOD_GROUPS, deepcopy(DEFAULT_MOOD_GROUPS[self.theme])
                )
            ),
            CONF_EXTRA_FIELDS: _validate_extra_fields(
                defaults.get(
                    CONF_EXTRA_FIELDS, deepcopy(DEFAULT_EXTRA_FIELDS[self.theme])
                )
            ),
            CONF_CUSTOM_THEME: _validate_custom_theme(
                defaults.get(CONF_CUSTOM_THEME, {})
            ),
        }
        self._lock = asyncio.Lock()
        self._loaded = False
        self._data: dict[str, Any] = {
            "config": deepcopy(self._default_config),
            "entries": [],
        }

    def _merge_config(self, raw_cfg: dict[str, Any] | None) -> dict[str, Any]:
        """Merge raw persisted config over defaults."""
        cfg = deepcopy(self._default_config)
        if not isinstance(raw_cfg, dict):
            return cfg
        if isinstance(raw_cfg.get(CONF_ENABLED), bool):
            cfg[CONF_ENABLED] = raw_cfg[CONF_ENABLED]
        if CONF_PORT in raw_cfg:
            try:
                cfg[CONF_PORT] = _validate_port(raw_cfg[CONF_PORT])
            except ValueError:
                pass
        if isinstance(raw_cfg.get(CONF_TITLE), str) and raw_cfg[CONF_TITLE].strip():
            cfg[CONF_TITLE] = raw_cfg[CONF_TITLE].strip()[:MAX_TITLE_LEN]
        if isinstance(raw_cfg.get(CONF_SUBTITLE), str):
            cfg[CONF_SUBTITLE] = raw_cfg[CONF_SUBTITLE].strip()[:MAX_SUBTITLE_LEN]
        if CONF_TILE_ERA in raw_cfg:
            try:
                cfg[CONF_TILE_ERA] = _validate_tile_era(raw_cfg[CONF_TILE_ERA])
            except ValueError:
                pass
        if isinstance(raw_cfg.get(CONF_TILE_ERA_ON_FORM), bool):
            cfg[CONF_TILE_ERA_ON_FORM] = raw_cfg[CONF_TILE_ERA_ON_FORM]
        if CONF_MOODS in raw_cfg:
            try:
                cfg[CONF_MOODS] = _validate_moods(raw_cfg[CONF_MOODS])
            except ValueError:
                pass
        if CONF_MOOD_GROUPS in raw_cfg:
            try:
                cfg[CONF_MOOD_GROUPS] = _validate_mood_groups(raw_cfg[CONF_MOOD_GROUPS])
            except ValueError:
                pass
        if CONF_EXTRA_FIELDS in raw_cfg:
            try:
                cfg[CONF_EXTRA_FIELDS] = _validate_extra_fields(raw_cfg[CONF_EXTRA_FIELDS])
            except ValueError:
                pass
        if CONF_CUSTOM_THEME in raw_cfg:
            try:
                cfg[CONF_CUSTOM_THEME] = _validate_custom_theme(raw_cfg[CONF_CUSTOM_THEME])
            except ValueError:
                pass
        cfg[CONF_THEME] = self.theme
        return cfg

    async def _migrate_legacy_ha_store_if_present(self) -> tuple[dict[str, Any], list[dict[str, Any]]] | None:
        """One-time migration from legacy HA JSON Store into SQLite."""
        if self._hass is None:
            return None
        from homeassistant.helpers.storage import Store

        legacy_store = Store(self._hass, STORAGE_VERSION, f"{DOMAIN}_{self.theme}")
        raw = await legacy_store.async_load()
        if not isinstance(raw, dict):
            return None
        cfg = self._merge_config(raw.get("config"))
        raw_entries = raw.get("entries")
        entries = [e for e in raw_entries if isinstance(e, dict) and e.get("id")] if isinstance(raw_entries, list) else []
        await asyncio.to_thread(_db_save_config, self._db_path, cfg)
        if entries:
            await asyncio.to_thread(_db_insert_entries_bulk, self._db_path, entries)
        return cfg, entries

    async def _ensure_loaded_locked(self) -> None:
        """Initialize SQLite DB and load data if not yet loaded (caller holds self._lock)."""
        if self._loaded:
            return

        raw_cfg, entries, is_empty = await asyncio.to_thread(_db_load, self._db_path)
        if is_empty:
            migrated = await self._migrate_legacy_ha_store_if_present()
            if migrated is not None:
                cfg, entries = migrated
            else:
                cfg = deepcopy(self._default_config)
                entries = []
                await asyncio.to_thread(_db_save_config, self._db_path, cfg)
        else:
            cfg = self._merge_config(raw_cfg)
            if raw_cfg != cfg:
                await asyncio.to_thread(_db_save_config, self._db_path, cfg)

        self._data = {"config": cfg, "entries": entries}
        self._loaded = True

    async def async_load(self) -> None:
        """Load store data from SQLite."""
        async with self._lock:
            await self._ensure_loaded_locked()

    def get_config(self) -> dict[str, Any]:
        """Return a copy of the current configuration."""
        return deepcopy(self._data["config"])

    async def async_get_config(self) -> dict[str, Any]:
        """Load if needed and return a copy of the current configuration."""
        async with self._lock:
            await self._ensure_loaded_locked()
            return deepcopy(self._data["config"])

    async def async_update_config(
        self,
        *,
        enabled: Any = None,
        port: Any = None,
        title: Any = None,
        subtitle: Any = None,
        tile_era: Any = None,
        tile_era_on_form: Any = None,
        moods: Any = None,
        mood_groups: Any = None,
        extra_fields: Any = None,
        custom_theme: Any = None,
    ) -> dict[str, Any]:
        """Validate and update configuration fields, then persist to SQLite."""
        async with self._lock:
            await self._ensure_loaded_locked()
            cfg = dict(self._data["config"])
            if enabled is not None:
                if not isinstance(enabled, bool):
                    raise ValueError("enabled must be a boolean")
                cfg[CONF_ENABLED] = enabled
            if port is not None:
                cfg[CONF_PORT] = _validate_port(port)
            if title is not None:
                cfg[CONF_TITLE] = _sanitize_text(
                    title, CONF_TITLE, MAX_TITLE_LEN, required=True
                )
            if subtitle is not None:
                cfg[CONF_SUBTITLE] = _sanitize_text(
                    subtitle, CONF_SUBTITLE, MAX_SUBTITLE_LEN
                )
            if tile_era is not None:
                cfg[CONF_TILE_ERA] = _validate_tile_era(tile_era)
            if tile_era_on_form is not None:
                if not isinstance(tile_era_on_form, bool):
                    raise ValueError("tile_era_on_form must be a boolean")
                cfg[CONF_TILE_ERA_ON_FORM] = tile_era_on_form
            if moods is not None:
                cfg[CONF_MOODS] = _validate_moods(moods)
            if mood_groups is not None:
                cfg[CONF_MOOD_GROUPS] = _validate_mood_groups(mood_groups)
            if extra_fields is not None:
                cfg[CONF_EXTRA_FIELDS] = _validate_extra_fields(extra_fields)
            if custom_theme is not None:
                cfg[CONF_CUSTOM_THEME] = _validate_custom_theme(custom_theme)
            cfg[CONF_THEME] = self.theme
            await asyncio.to_thread(_db_save_config, self._db_path, cfg)
            self._data["config"] = cfg
            return deepcopy(cfg)

    def get_entries(self, limit: int | None = None) -> list[dict[str, Any]]:
        """Return entries (newest first), optionally capped by limit."""
        entries = self._data["entries"]
        if limit is not None:
            entries = entries[:limit]
        return deepcopy(entries)

    async def async_get_entries(self, limit: int | None = None) -> list[dict[str, Any]]:
        """Load if needed and return entries (newest first)."""
        async with self._lock:
            await self._ensure_loaded_locked()
            return self.get_entries(limit=limit)

    async def async_add_entry(self, payload: dict[str, Any]) -> dict[str, Any]:
        """Validate and store a new guestbook entry in SQLite (newest first)."""
        if not isinstance(payload, dict):
            raise ValueError("Entry payload must be a JSON object")

        author = _sanitize_text(
            payload.get("author"), "author", MAX_AUTHOR_LEN, required=True
        )
        message = _sanitize_text(
            payload.get("message"), "message", MAX_MESSAGE_LEN, required=True
        )
        mood = _sanitize_text(payload.get("mood"), "mood", MAX_MOOD_LEN)
        drawing = _validate_drawing(payload.get("drawing"))
        extra = _validate_extra(payload.get("extra"))
        raw_theme = payload.get("theme")
        theme = _validate_theme(raw_theme) if raw_theme is not None else self.theme

        entry = {
            "id": str(uuid.uuid4()),
            "author": author,
            "message": message,
            "mood": mood,
            "drawing": drawing,
            "extra": extra,
            "theme": theme,
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        async with self._lock:
            await self._ensure_loaded_locked()
            await asyncio.to_thread(_db_insert_entry, self._db_path, entry)
            self._data["entries"].insert(0, entry)
            return deepcopy(entry)

    async def async_delete_entry(self, entry_id: str) -> bool:
        """Delete an entry by ID from SQLite. Returns True if found and deleted."""
        async with self._lock:
            await self._ensure_loaded_locked()
            deleted = await asyncio.to_thread(_db_delete_entry, self._db_path, entry_id)
            if not deleted:
                return False
            self._data["entries"] = [
                item for item in self._data["entries"] if item.get("id") != entry_id
            ]
            return True

    async def clear_entries(self) -> None:
        """Delete all entries for this theme without changing config/port/enabled."""
        async with self._lock:
            await self._ensure_loaded_locked()
            await asyncio.to_thread(_db_clear_entries, self._db_path)
            self._data["entries"] = []
