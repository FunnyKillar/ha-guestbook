"""Lightweight aiohttp web server for the public Guestbook UI and API."""

from __future__ import annotations

from collections.abc import Awaitable, Callable
import inspect
from pathlib import Path
from typing import Any

from aiohttp import web

from .const import (
    CONF_CUSTOM_THEME,
    CONF_EXTRA_FIELDS,
    CONF_MOODS,
    CONF_MOOD_GROUPS,
    CONF_SUBTITLE,
    CONF_THEME,
    CONF_TILE_ERA,
    CONF_TILE_ERA_ON_FORM,
    CONF_TITLE,
    DEFAULT_EXTRA_FIELDS,
    DEFAULT_MOODS,
    DEFAULT_MOOD_GROUPS,
    DEFAULT_PORT,
    DEFAULT_TILE_ERA,
)
from .store import GuestbookStore

ChangeCallback = Callable[[], Awaitable[None] | None]


async def _notify(callback: ChangeCallback | None) -> None:
    """Invoke an optional sync or async change callback."""
    if callback is None:
        return
    result = callback()
    if inspect.isawaitable(result):
        await result


def create_app(
    store: GuestbookStore,
    on_entry_added: ChangeCallback | None = None,
    static_dir: Path | None = None,
) -> web.Application:
    """Create the aiohttp Application for the public guestbook."""
    guest_dir = static_dir or (Path(__file__).resolve().parent / "www" / "guest")
    app = web.Application(client_max_size=1024 * 1024)

    async def handle_get_config(_request: web.Request) -> web.Response:
        config = await store.async_get_config()
        theme = config[CONF_THEME]
        return web.json_response(
            {
                CONF_TITLE: config[CONF_TITLE],
                CONF_SUBTITLE: config[CONF_SUBTITLE],
                CONF_THEME: theme,
                CONF_TILE_ERA: config.get(CONF_TILE_ERA, DEFAULT_TILE_ERA),
                CONF_TILE_ERA_ON_FORM: bool(config.get(CONF_TILE_ERA_ON_FORM, False)),
                CONF_MOODS: config.get(CONF_MOODS, DEFAULT_MOODS[theme]),
                CONF_MOOD_GROUPS: config.get(
                    CONF_MOOD_GROUPS, DEFAULT_MOOD_GROUPS[theme]
                ),
                CONF_EXTRA_FIELDS: config.get(
                    CONF_EXTRA_FIELDS, DEFAULT_EXTRA_FIELDS[theme]
                ),
                CONF_CUSTOM_THEME: config.get(CONF_CUSTOM_THEME, {}),
            }
        )

    async def handle_get_entries(request: web.Request) -> web.Response:
        raw_limit = request.query.get("limit", "50")
        try:
            limit = int(raw_limit)
        except ValueError:
            return web.json_response(
                {"error": "limit must be an integer"}, status=400
            )
        limit = max(1, min(limit, 500))
        entries = await store.async_get_entries(limit=limit)
        return web.json_response({"entries": entries})

    async def handle_post_entry(request: web.Request) -> web.Response:
        try:
            payload: Any = await request.json()
        except Exception:
            return web.json_response({"error": "Invalid JSON payload"}, status=400)

        if not isinstance(payload, dict):
            return web.json_response(
                {"error": "Payload must be a JSON object"}, status=400
            )

        try:
            entry = await store.async_add_entry(payload)
        except ValueError as err:
            return web.json_response({"error": str(err)}, status=400)

        await _notify(on_entry_added)
        return web.json_response({"entry": entry}, status=201)

    app.router.add_get("/api/config", handle_get_config)
    app.router.add_get("/api/entries", handle_get_entries)
    app.router.add_post("/api/entries", handle_post_entry)

    if guest_dir.is_dir():
        index_file = guest_dir / "index.html"
        dashboard_file = guest_dir / "dashboard.html"

        async def handle_index(_request: web.Request) -> web.StreamResponse:
            if not index_file.is_file():
                raise web.HTTPNotFound()
            return web.FileResponse(index_file)

        async def handle_dashboard(_request: web.Request) -> web.StreamResponse:
            if not dashboard_file.is_file():
                raise web.HTTPNotFound()
            return web.FileResponse(dashboard_file)

        app.router.add_get("/", handle_index)
        for route in ("/Dashboard", "/Dashboard/", "/dashboard", "/dashboard/"):
            app.router.add_get(route, handle_dashboard)
        app.router.add_static("/", guest_dir, show_index=False)

    return app


class GuestbookServer:
    """Lifecycle wrapper for the public guestbook aiohttp server."""

    def __init__(
        self,
        store: GuestbookStore,
        host: str = "0.0.0.0",
        port: int = DEFAULT_PORT,
        on_entry_added: ChangeCallback | None = None,
        static_dir: Path | None = None,
    ) -> None:
        self.store = store
        self.host = host
        self.port = port
        self.on_entry_added = on_entry_added
        self.static_dir = static_dir
        self._runner: web.AppRunner | None = None
        self._site: web.TCPSite | None = None

    async def start(self) -> None:
        """Start listening for HTTP requests."""
        if self._runner is not None:
            return
        app = create_app(
            self.store,
            on_entry_added=self.on_entry_added,
            static_dir=self.static_dir,
        )
        self._runner = web.AppRunner(app)
        await self._runner.setup()
        self._site = web.TCPSite(self._runner, self.host, self.port)
        await self._site.start()

    async def stop(self) -> None:
        """Stop the HTTP server and clean up resources."""
        if self._runner is not None:
            await self._runner.cleanup()
            self._runner = None
            self._site = None
