"""Home Assistant integration for the multi-theme local Guestbook."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

from aiohttp import web
from homeassistant.components import frontend, panel_custom
from homeassistant.components.http import HomeAssistantView
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send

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
    DEFAULT_PORTS,
    DEFAULT_SUBTITLE,
    DEFAULT_THEME,
    DEFAULT_TITLES,
    DOMAIN,
    MAX_PORT,
    MIN_PORT,
    PANEL_ICON,
    PANEL_TITLE,
    PANEL_URL_PATH,
    PLATFORMS,
    SIGNAL_ENTRIES_UPDATED,
    STATIC_URL_PATH,
    THEMES,
)
from .server import GuestbookServer
from .store import GuestbookStore, _validate_port

_LOGGER = logging.getLogger(__name__)


def _get_active_entry_data(hass: HomeAssistant) -> dict[str, Any] | None:
    """Return the first active Guestbook entry runtime dict."""
    domain_data = hass.data.get(DOMAIN, {})
    for value in domain_data.values():
        if isinstance(value, dict) and "stores" in value:
            return value
    return None


def _build_state_payload(stores: dict[str, GuestbookStore]) -> dict[str, Any]:
    """Build the full multi-guestbook state payload for the HA admin panel."""
    guestbooks: dict[str, Any] = {}
    for theme in THEMES:
        store = stores[theme]
        entries = store.get_entries()
        guestbooks[theme] = {
            "config": store.get_config(),
            "entries": entries,
            "count": len(entries),
        }
    return {"guestbooks": guestbooks}


def _pick_non_colliding_port(theme: str, used_port: int) -> int:
    """Return default port for theme, or an unused 60000+ port if it collides."""
    candidate = DEFAULT_PORTS[theme]
    if candidate != used_port:
        return candidate
    for fallback in DEFAULT_PORTS.values():
        if fallback != used_port:
            return fallback
    return 60004


class GuestbookAdminStateView(HomeAssistantView):
    """Authenticated HA view returning state for all 3 guestbooks."""

    url = "/api/guestbook_admin/state"
    name = "api:guestbook_admin:state"
    requires_auth = True

    async def get(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app["hass"]
        data = _get_active_entry_data(hass)
        if data is None:
            return self.json_message("Guestbook not loaded", status_code=503)
        return self.json(_build_state_payload(data["stores"]))


class GuestbookAdminConfigView(HomeAssistantView):
    """Authenticated HA view updating config, port, or enabled state for a theme."""

    url = "/api/guestbook_admin/config"
    name = "api:guestbook_admin:config"
    requires_auth = True

    async def post(self, request: web.Request) -> web.Response:
        hass: HomeAssistant = request.app["hass"]
        data = _get_active_entry_data(hass)
        if data is None:
            return self.json_message("Guestbook not loaded", status_code=503)

        try:
            payload: Any = await request.json()
        except Exception:
            return self.json_message("Invalid JSON payload", status_code=400)

        if not isinstance(payload, dict):
            return self.json_message("Payload must be a JSON object", status_code=400)

        theme = payload.get(CONF_THEME)
        if not isinstance(theme, str) or theme not in THEMES:
            return self.json_message(f"theme must be one of {THEMES}", status_code=400)

        stores: dict[str, GuestbookStore] = data["stores"]
        servers: dict[str, GuestbookServer] = data["servers"]
        store = stores[theme]
        old_cfg = store.get_config()

        new_enabled = (
            payload[CONF_ENABLED]
            if CONF_ENABLED in payload
            else old_cfg[CONF_ENABLED]
        )
        if not isinstance(new_enabled, bool):
            return self.json_message("enabled must be a boolean", status_code=400)

        try:
            new_port = (
                _validate_port(payload[CONF_PORT])
                if CONF_PORT in payload
                else old_cfg[CONF_PORT]
            )
        except ValueError as err:
            return self.json_message(str(err), status_code=400)

        if new_enabled:
            for other_theme, other_store in stores.items():
                if other_theme == theme:
                    continue
                other_cfg = other_store.get_config()
                if other_cfg[CONF_ENABLED] and other_cfg[CONF_PORT] == new_port:
                    return self.json_message(
                        f"Port {new_port} is already in use by '{other_theme}'",
                        status_code=400,
                    )

        try:
            new_cfg = await store.async_update_config(
                enabled=payload.get(CONF_ENABLED),
                port=payload.get(CONF_PORT),
                title=payload.get(CONF_TITLE),
                subtitle=payload.get(CONF_SUBTITLE),
                tile_era=payload.get(CONF_TILE_ERA),
                tile_era_on_form=payload.get(CONF_TILE_ERA_ON_FORM),
                moods=payload.get(CONF_MOODS),
                mood_groups=payload.get(CONF_MOOD_GROUPS),
                extra_fields=payload.get(CONF_EXTRA_FIELDS),
                custom_theme=payload.get(CONF_CUSTOM_THEME),
            )
        except ValueError as err:
            return self.json_message(str(err), status_code=400)

        if new_cfg[CONF_ENABLED]:
            needs_restart = (
                not old_cfg[CONF_ENABLED]
                or new_cfg[CONF_PORT] != old_cfg[CONF_PORT]
                or theme not in servers
            )
            if needs_restart:
                if theme in servers:
                    await servers.pop(theme).stop()
                srv = GuestbookServer(
                    store=store,
                    port=new_cfg[CONF_PORT],
                    on_entry_added=data["notify_update"],
                )
                try:
                    await srv.start()
                except OSError as err:
                    await store.async_update_config(
                        enabled=old_cfg[CONF_ENABLED],
                        port=old_cfg[CONF_PORT],
                        title=old_cfg[CONF_TITLE],
                        subtitle=old_cfg[CONF_SUBTITLE],
                    )
                    if old_cfg[CONF_ENABLED]:
                        old_srv = GuestbookServer(
                            store=store,
                            port=old_cfg[CONF_PORT],
                            on_entry_added=data["notify_update"],
                        )
                        await old_srv.start()
                        servers[theme] = old_srv
                    return self.json_message(
                        f"Could not bind port {new_cfg['port']}: {err}",
                        status_code=400,
                    )
                servers[theme] = srv
        elif theme in servers:
            await servers.pop(theme).stop()

        data["notify_update"]()
        return self.json(_build_state_payload(stores))


class GuestbookAdminDeleteEntryView(HomeAssistantView):
    """Authenticated HA view deleting a guestbook entry from a theme store."""

    url = "/api/guestbook_admin/entries/{theme}/{entry_id}"
    name = "api:guestbook_admin:entry"
    requires_auth = True

    async def delete(
        self, request: web.Request, theme: str, entry_id: str
    ) -> web.Response:
        hass: HomeAssistant = request.app["hass"]
        data = _get_active_entry_data(hass)
        if data is None:
            return self.json_message("Guestbook not loaded", status_code=503)

        if theme not in THEMES:
            return self.json_message(f"theme must be one of {THEMES}", status_code=400)

        store: GuestbookStore = data["stores"][theme]
        deleted = await store.async_delete_entry(entry_id)
        if not deleted:
            return self.json_message("Entry not found", status_code=404)

        data["notify_update"]()
        return self.json({"deleted": entry_id, "theme": theme})


class GuestbookAdminResetView(HomeAssistantView):
    """Authenticated HA view clearing all entries for a specific theme."""

    url = "/api/guestbook_admin/reset/{theme}"
    name = "api:guestbook_admin:reset"
    requires_auth = True

    async def post(self, request: web.Request, theme: str) -> web.Response:
        hass: HomeAssistant = request.app["hass"]
        data = _get_active_entry_data(hass)
        if data is None:
            return self.json_message("Guestbook not loaded", status_code=503)

        if theme not in THEMES:
            return self.json_message(f"theme must be one of {THEMES}", status_code=400)

        store: GuestbookStore = data["stores"][theme]
        await store.clear_entries()
        data["notify_update"]()
        return self.json({"reset": theme})


def _versioned_static_url(filename: str) -> str:
    """Return static URL with mtime cache-buster if the asset exists."""
    asset = Path(__file__).resolve().parent / "www" / "ha" / filename
    try:
        version = int(asset.stat().st_mtime)
    except OSError:
        version = 0
    return f"{STATIC_URL_PATH}/{filename}?v={version}"


async def _register_static_and_views(hass: HomeAssistant) -> None:
    """Register static assets, Lovelace card resource, and admin views once."""
    domain_data = hass.data.setdefault(DOMAIN, {})
    if domain_data.get("_http_registered"):
        return

    ha_www_dir = Path(__file__).resolve().parent / "www" / "ha"
    if hasattr(hass.http, "async_register_static_paths"):
        from homeassistant.components.http import StaticPathConfig

        await hass.http.async_register_static_paths(
            [StaticPathConfig(STATIC_URL_PATH, str(ha_www_dir), cache_headers=False)]
        )
    else:
        hass.http.register_static_path(
            STATIC_URL_PATH, str(ha_www_dir), cache_headers=False
        )

    if hasattr(frontend, "add_extra_js_url"):
        frontend.add_extra_js_url(hass, _versioned_static_url("guestbook-card.js"))

    hass.http.register_view(GuestbookAdminStateView)
    hass.http.register_view(GuestbookAdminConfigView)
    hass.http.register_view(GuestbookAdminDeleteEntryView)
    hass.http.register_view(GuestbookAdminResetView)
    domain_data["_http_registered"] = True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up all 3 Guestbook themes from a config entry."""
    initial_theme = entry.data.get(CONF_THEME, DEFAULT_THEME)
    if initial_theme not in THEMES:
        initial_theme = DEFAULT_THEME
    raw_port = entry.data.get(CONF_PORT)
    try:
        initial_port = _validate_port(raw_port)
    except ValueError:
        initial_port = DEFAULT_PORTS[initial_theme]
        _LOGGER.warning(
            "Invalid or legacy port %r in config entry; falling back to %s (%s-%s)",
            raw_port,
            initial_port,
            MIN_PORT,
            MAX_PORT,
        )
        hass.config_entries.async_update_entry(
            entry, data={**entry.data, CONF_PORT: initial_port}
        )

    @callback
    def notify_update() -> None:
        async_dispatcher_send(hass, SIGNAL_ENTRIES_UPDATED)

    stores: dict[str, GuestbookStore] = {}
    servers: dict[str, GuestbookServer] = {}

    for theme in THEMES:
        is_initial = theme == initial_theme
        default_config = {
            CONF_ENABLED: is_initial,
            CONF_PORT: (
                initial_port
                if is_initial
                else _pick_non_colliding_port(theme, initial_port)
            ),
            CONF_TITLE: (
                entry.data.get(CONF_TITLE, DEFAULT_TITLES[theme])
                if is_initial
                else DEFAULT_TITLES[theme]
            ),
            CONF_SUBTITLE: (
                entry.data.get(CONF_SUBTITLE, DEFAULT_SUBTITLE)
                if is_initial
                else DEFAULT_SUBTITLE
            ),
        }
        store = GuestbookStore(hass=hass, theme=theme, default_config=default_config)
        await store.async_load()
        stores[theme] = store

        cfg = store.get_config()
        if cfg[CONF_ENABLED]:
            srv = GuestbookServer(
                store=store,
                port=cfg[CONF_PORT],
                on_entry_added=notify_update,
            )
            await srv.start()
            servers[theme] = srv

    await _register_static_and_views(hass)

    await panel_custom.async_register_panel(
        hass,
        webcomponent_name="guestbook-admin-panel",
        frontend_url_path=PANEL_URL_PATH,
        module_url=_versioned_static_url("guestbook-admin-panel.js"),
        sidebar_title=PANEL_TITLE,
        sidebar_icon=PANEL_ICON,
        require_admin=True,
    )

    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = {
        "stores": stores,
        "servers": servers,
        "notify_update": notify_update,
    }

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Unload the Guestbook config entry and stop all running HTTP servers."""
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)

    domain_data = hass.data.get(DOMAIN, {})
    entry_data = domain_data.pop(entry.entry_id, None)
    if entry_data is not None:
        for srv in entry_data["servers"].values():
            await srv.stop()

    frontend.async_remove_panel(hass, PANEL_URL_PATH)
    return unload_ok
