"""Unit tests for the public aiohttp Guestbook server."""

from __future__ import annotations

import base64
from pathlib import Path
import tempfile
import unittest

from aiohttp.test_utils import TestClient, TestServer

from tests._loader import load_guestbook_module

const = load_guestbook_module("const")
store_mod = load_guestbook_module("store")
server_mod = load_guestbook_module("server")

GuestbookStore = store_mod.GuestbookStore
create_app = server_mod.create_app

VALID_PNG_B64 = base64.b64encode(b"\x89PNG\r\n\x1a\nimg").decode("ascii")
VALID_DRAWING = f"{const.DRAWING_PREFIX}{VALID_PNG_B64}"


class TestGuestbookServer(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        tmp_path = Path(self._tmpdir.name)
        self.store = GuestbookStore(
            file_path=tmp_path / "guestbook_wedding.db",
            theme="wedding",
            default_config={
                "enabled": True,
                "port": 60002,
                "title": "Testbuch",
                "subtitle": "Willkommen",
            },
        )
        await self.store.async_load()

        self.static_dir = tmp_path / "www"
        self.static_dir.mkdir()
        (self.static_dir / "index.html").write_text("<h1>Guestbook</h1>", encoding="utf-8")
        (self.static_dir / "dashboard.html").write_text("<h1>Photo-Wall</h1>", encoding="utf-8")

        self.callback_count = 0

        async def on_added() -> None:
            self.callback_count += 1

        app = create_app(
            self.store,
            on_entry_added=on_added,
            static_dir=self.static_dir,
        )
        self.client = TestClient(TestServer(app))
        await self.client.start_server()

    async def asyncTearDown(self) -> None:
        await self.client.close()
        self._tmpdir.cleanup()

    async def test_get_index_and_config(self) -> None:
        res_index = await self.client.get("/")
        self.assertEqual(res_index.status, 200)
        self.assertIn("Guestbook", await res_index.text())

        for dash_path in ("/Dashboard", "/dashboard"):
            res_dash = await self.client.get(dash_path)
            self.assertEqual(res_dash.status, 200)
            self.assertIn("Photo-Wall", await res_dash.text())

        res_cfg = await self.client.get("/api/config")
        self.assertEqual(res_cfg.status, 200)
        data = await res_cfg.json()
        self.assertEqual(
            data,
            {
                "title": "Testbuch",
                "subtitle": "Willkommen",
                "theme": "wedding",
                "tile_era": "all",
                "tile_era_on_form": False,
                "moods": const.DEFAULT_MOODS["wedding"],
                "mood_groups": const.DEFAULT_MOOD_GROUPS["wedding"],
                "extra_fields": const.DEFAULT_EXTRA_FIELDS["wedding"],
                "custom_theme": {},
            },
        )

    async def test_post_and_get_entries(self) -> None:
        post_res = await self.client.post(
            "/api/entries",
            json={
                "author": "Clara",
                "message": "Alles Gute!",
                "mood": "🥂",
                "drawing": VALID_DRAWING,
                "extra": {"Tischnummer / Gruppe": "Tisch 2"},
            },
        )
        self.assertEqual(post_res.status, 201)
        body = await post_res.json()
        self.assertIn("entry", body)
        self.assertEqual(body["entry"]["author"], "Clara")
        self.assertEqual(body["entry"]["theme"], "wedding")
        self.assertEqual(self.callback_count, 1)

        await self.client.post(
            "/api/entries",
            json={"author": "David", "message": "Viel Glück!"},
        )
        self.assertEqual(self.callback_count, 2)

        list_res = await self.client.get("/api/entries?limit=1")
        self.assertEqual(list_res.status, 200)
        list_body = await list_res.json()
        self.assertEqual(len(list_body["entries"]), 1)
        self.assertEqual(list_body["entries"][0]["author"], "David")

    async def test_invalid_payloads_and_queries(self) -> None:
        bad_limit = await self.client.get("/api/entries?limit=abc")
        self.assertEqual(bad_limit.status, 400)

        bad_json = await self.client.post(
            "/api/entries",
            data="{not-json",
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(bad_json.status, 400)

        non_obj = await self.client.post("/api/entries", json=["not", "an", "object"])
        self.assertEqual(non_obj.status, 400)

        missing_author = await self.client.post("/api/entries", json={"message": "Hi"})
        self.assertEqual(missing_author.status, 400)

        bad_drawing = await self.client.post(
            "/api/entries",
            json={
                "author": "Eve",
                "message": "Hi",
                "drawing": "data:image/svg+xml;base64,PHN2Zz4=",
            },
        )
        self.assertEqual(bad_drawing.status, 400)

        bad_theme = await self.client.post(
            "/api/entries",
            json={"author": "Eve", "message": "Hi", "theme": "unknown"},
        )
        self.assertEqual(bad_theme.status, 400)

        self.assertEqual(self.callback_count, 0)


if __name__ == "__main__":
    unittest.main()
