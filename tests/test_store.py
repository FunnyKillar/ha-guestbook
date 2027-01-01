"""Unit tests for GuestbookStore (SQLite .db per-theme persistence)."""

from __future__ import annotations

import asyncio
import base64
from pathlib import Path
import sqlite3
import tempfile
import unittest

from tests._loader import load_guestbook_module

const = load_guestbook_module("const")
store_mod = load_guestbook_module("store")
GuestbookStore = store_mod.GuestbookStore

VALID_PNG_B64 = base64.b64encode(b"\x89PNG\r\n\x1a\nfake-png-bytes").decode("ascii")
VALID_DRAWING = f"{const.DRAWING_PREFIX}{VALID_PNG_B64}"


class TestGuestbookStore(unittest.IsolatedAsyncioTestCase):
    async def asyncSetUp(self) -> None:
        self._tmpdir = tempfile.TemporaryDirectory()
        self.tmp_path = Path(self._tmpdir.name)
        self.store_path = self.tmp_path / "guestbook_toilet.db"
        self.store = GuestbookStore(
            file_path=self.store_path,
            theme="toilet",
            default_config={"enabled": True, "port": 60001},
        )
        await self.store.async_load()

    async def asyncTearDown(self) -> None:
        self._tmpdir.cleanup()

    def test_requires_hass_or_file_path(self) -> None:
        with self.assertRaises(ValueError):
            GuestbookStore()

    def test_sqlite_db_file_created_with_schema(self) -> None:
        self.assertTrue(self.store_path.is_file())
        with sqlite3.connect(self.store_path) as conn:
            tables = {
                row[0]
                for row in conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table'"
                ).fetchall()
            }
        self.assertIn("config", tables)
        self.assertIn("entries", tables)

    async def test_separate_db_isolation_per_theme(self) -> None:
        stores = {
            theme: GuestbookStore(
                file_path=self.tmp_path / f"db_{theme}.db",
                theme=theme,
                default_config={
                    "enabled": theme == "toilet",
                    "port": const.DEFAULT_PORTS[theme],
                },
            )
            for theme in const.THEMES
        }
        for s in stores.values():
            await s.async_load()

        await stores["toilet"].async_add_entry({"author": "Klo-Gast", "message": "Top!"})
        await stores["wedding"].async_add_entry({"author": "Brautpaar-Fan", "message": "Alles Gute!"})

        self.assertEqual(len(await stores["toilet"].async_get_entries()), 1)
        self.assertEqual(len(await stores["wedding"].async_get_entries()), 1)
        self.assertEqual(len(await stores["party"].async_get_entries()), 0)

        self.assertEqual((await stores["toilet"].async_get_config())["port"], 60001)
        self.assertEqual((await stores["wedding"].async_get_config())["port"], 60002)
        self.assertEqual((await stores["party"].async_get_config())["port"], 60003)

    async def test_add_list_delete_and_persistence(self) -> None:
        first = await self.store.async_add_entry(
            {
                "author": "  Alice  ",
                "message": "Erster Eintrag!",
                "mood": "🥳",
                "drawing": VALID_DRAWING,
                "extra": {"Songwunsch": "Dancing Queen", "Empty": None},
            }
        )
        second = await self.store.async_add_entry(
            {
                "author": "Bob",
                "message": "Zweiter Eintrag!",
            }
        )

        entries = await self.store.async_get_entries()
        self.assertEqual(len(entries), 2)
        self.assertEqual(entries[0]["id"], second["id"])
        self.assertEqual(entries[1]["id"], first["id"])
        self.assertEqual(entries[1]["author"], "Alice")
        self.assertEqual(entries[1]["drawing"], VALID_DRAWING)
        self.assertEqual(entries[1]["extra"], {"Songwunsch": "Dancing Queen", "Empty": ""})

        limited = await self.store.async_get_entries(limit=1)
        self.assertEqual(len(limited), 1)
        self.assertEqual(limited[0]["id"], second["id"])

        reloaded = GuestbookStore(file_path=self.store_path, theme="toilet")
        await reloaded.async_load()
        reloaded_entries = await reloaded.async_get_entries()
        self.assertEqual(len(reloaded_entries), 2)
        self.assertEqual(reloaded_entries[0]["author"], "Bob")

        self.assertTrue(await reloaded.async_delete_entry(first["id"]))
        self.assertFalse(await reloaded.async_delete_entry("non-existent-id"))
        remaining = await reloaded.async_get_entries()
        self.assertEqual(len(remaining), 1)
        self.assertEqual(remaining[0]["id"], second["id"])

    async def test_port_validation_enable_disable_and_clear_entries(self) -> None:
        await self.store.async_add_entry({"author": "Max", "message": "Bleibt erhalten"})

        # Disable preserves entries
        cfg = await self.store.async_update_config(enabled=False)
        self.assertFalse(cfg["enabled"])
        self.assertEqual(len(await self.store.async_get_entries()), 1)

        # Valid port bounds 60000-65535
        cfg = await self.store.async_update_config(enabled=True, port=60000, title="Neu", subtitle="Sub")
        self.assertEqual(cfg["port"], 60000)
        self.assertTrue(cfg["enabled"])
        cfg = await self.store.async_update_config(port=65535)
        self.assertEqual(cfg["port"], 65535)

        for bad_port in (8099, 59999, 65536, "abc", True):
            with self.assertRaises(ValueError, msg=f"Should reject port {bad_port!r}"):
                await self.store.async_update_config(port=bad_port)

        # clear_entries resets entries without touching config/port/enabled
        await self.store.clear_entries()
        self.assertEqual(await self.store.async_get_entries(), [])
        after_cfg = await self.store.async_get_config()
        self.assertEqual(after_cfg["port"], 65535)
        self.assertEqual(after_cfg["title"], "Neu")
        self.assertTrue(after_cfg["enabled"])

    async def test_tile_era_validation_and_persistence(self) -> None:
        self.assertEqual((await self.store.async_get_config())["tile_era"], "all")

        for era in const.TILE_ERAS:
            cfg = await self.store.async_update_config(tile_era=era)
            self.assertEqual(cfg["tile_era"], era)

        for bad_era in ("1970s", "unknown", "", 123):
            with self.assertRaises(ValueError, msg=f"Should reject tile_era {bad_era!r}"):
                await self.store.async_update_config(tile_era=bad_era)

        reloaded = GuestbookStore(file_path=self.store_path, theme="toilet")
        await reloaded.async_load()
        self.assertEqual((await reloaded.async_get_config())["tile_era"], const.TILE_ERAS[-1])

    async def test_moods_and_extra_fields_validation_and_persistence(self) -> None:
        cfg = await self.store.async_get_config()
        self.assertEqual(cfg["moods"], const.DEFAULT_MOODS["toilet"])
        self.assertEqual(cfg["extra_fields"], const.DEFAULT_EXTRA_FIELDS["toilet"])

        custom_moods = [
            {"emoji": "😎", "label": "Cool"},
            {"emoji": "🚀", "label": "Schnell"},
        ]
        custom_fields = [
            {
                "key": "Lieblingsfarbe",
                "label": "Lieblingsfarbe?",
                "type": "text",
                "placeholder": "z. B. Blau",
                "maxLength": 50,
            },
            {
                "key": "Note",
                "label": "Schulnote",
                "type": "select",
                "options": ["1", "2", "3"],
            },
        ]
        expected_fields = [
            {
                "key": "Lieblingsfarbe",
                "label": "Lieblingsfarbe?",
                "type": "text",
                "placeholder": "z. B. Blau",
                "options": [],
                "maxLength": 50,
            },
            {
                "key": "Note",
                "label": "Schulnote",
                "type": "select",
                "placeholder": "",
                "options": ["1", "2", "3"],
                "maxLength": 200,
            },
        ]
        updated = await self.store.async_update_config(
            moods=custom_moods,
            extra_fields=custom_fields,
        )
        self.assertEqual(updated["moods"], custom_moods)
        self.assertEqual(updated["extra_fields"], expected_fields)

        # Edit / delete (e.g., remove one mood and clear extra_fields)
        updated2 = await self.store.async_update_config(
            moods=[custom_moods[0]],
            extra_fields=[],
        )
        self.assertEqual(updated2["moods"], [custom_moods[0]])
        self.assertEqual(updated2["extra_fields"], [])

        # Invalid moods / extra_fields rejected
        for bad_moods in ([], "not-a-list", [{"emoji": "", "label": "x"}], [{"emoji": "😀"}]):
            with self.assertRaises(ValueError):
                await self.store.async_update_config(moods=bad_moods)

        for bad_fields in (
            "not-a-list",
            [{"key": "k", "label": "L", "type": "checkbox"}],
            [{"key": "k", "label": "L", "type": "select", "options": []}],
        ):
            with self.assertRaises(ValueError):
                await self.store.async_update_config(extra_fields=bad_fields)

        reloaded = GuestbookStore(file_path=self.store_path, theme="toilet")
        await reloaded.async_load()
        reloaded_cfg = await reloaded.async_get_config()
        self.assertEqual(reloaded_cfg["moods"], [custom_moods[0]])
        self.assertEqual(reloaded_cfg["extra_fields"], [])

    async def test_mood_groups_and_combined_mood_persistence(self) -> None:
        self.assertEqual(const.MAX_MOOD_LEN, 64)
        cfg = await self.store.async_get_config()
        self.assertEqual(cfg["mood_groups"], ["Vor dem Kacken", "Nach dem Kacken"])

        combined_entry = await self.store.async_add_entry(
            {"author": "Tester", "message": "Erledigt", "mood": "🙂 → 😄"}
        )
        self.assertEqual(combined_entry["mood"], "🙂 → 😄")

        updated = await self.store.async_update_config(
            mood_groups=["Vorher", "Nachher"]
        )
        self.assertEqual(updated["mood_groups"], ["Vorher", "Nachher"])

        cleared = await self.store.async_update_config(mood_groups=[])
        self.assertEqual(cleared["mood_groups"], [])

        for bad_groups in ("not-a-list", ["A", "B", "C"], ["X" * 41], [123]):
            with self.assertRaises(ValueError):
                await self.store.async_update_config(mood_groups=bad_groups)

        await self.store.async_update_config(mood_groups=["Start", "Ende"])
        reloaded = GuestbookStore(file_path=self.store_path, theme="toilet")
        await reloaded.async_load()
        self.assertEqual(
            (await reloaded.async_get_config())["mood_groups"],
            ["Start", "Ende"],
        )

    async def test_rating_extra_fields_and_toilet_defaults(self) -> None:
        self.assertEqual(const.MAX_EXTRA_ITEMS, 16)
        default_fields = (await self.store.async_get_config())["extra_fields"]
        keys = [f["key"] for f in default_fields]
        self.assertNotIn("Bewertung", keys)
        rating_keys = [f["key"] for f in default_fields if f["type"] == "rating"]
        self.assertEqual(
            rating_keys,
            [
                "Hygiene",
                "Wasserkomfort",
                "Sauberkeit",
                "Toilettenpapier",
                "Gerüche",
                "Beleuchtung",
            ],
        )

        custom_rating = [
            {
                "key": "Wohlfuehlfaktor",
                "label": "Wohlfühlfaktor",
                "type": "rating",
            }
        ]
        updated = await self.store.async_update_config(extra_fields=custom_rating)
        self.assertEqual(updated["extra_fields"][0]["type"], "rating")
        self.assertEqual(
            updated["extra_fields"][0]["options"],
            ["1", "2", "3", "4", "5"],
        )

    async def test_custom_theme_validation_and_persistence(self) -> None:
        self.assertEqual((await self.store.async_get_config())["custom_theme"], {})

        svg_b64 = base64.b64encode(b"<svg xmlns='http://www.w3.org/2000/svg'/>").decode("ascii")
        valid_theme = {
            "bg_color": "#112233",
            "card_color": "#ffffff",
            "accent_color": "#ff6600",
            "text_color": "#222222",
            "font_style": "serif",
            "bg_opacity": 0.85,
            "bg_image": VALID_DRAWING,
            "header_image": f"data:image/svg+xml;base64,{svg_b64}",
        }
        updated = await self.store.async_update_config(custom_theme=valid_theme)
        self.assertEqual(updated["custom_theme"]["bg_color"], "#112233")
        self.assertEqual(updated["custom_theme"]["font_style"], "serif")
        self.assertAlmostEqual(updated["custom_theme"]["bg_opacity"], 0.85)

        reloaded = GuestbookStore(file_path=self.store_path, theme="toilet")
        await reloaded.async_load()
        self.assertEqual(
            (await reloaded.async_get_config())["custom_theme"]["header_image"],
            valid_theme["header_image"],
        )

        for bad_theme in (
            "not-a-dict",
            {"bg_color": "red"},
            {"font_style": "comic-sans"},
            {"bg_opacity": 0.1},
            {"bg_opacity": 1.5},
            {"bg_image": "javascript:alert(1)"},
            {"header_image": "data:text/html;base64,PHNjcmlwdD4="},
        ):
            with self.assertRaises(ValueError, msg=f"Should reject {bad_theme!r}"):
                await self.store.async_update_config(custom_theme=bad_theme)

        reset_cfg = await self.store.async_update_config(custom_theme={})
        self.assertEqual(reset_cfg["custom_theme"], {})

    async def test_validation_limits_and_sanitization(self) -> None:
        with self.assertRaises(ValueError):
            await self.store.async_add_entry({"author": "   ", "message": "hi"})

        with self.assertRaises(ValueError):
            await self.store.async_add_entry({"author": "A" * (const.MAX_AUTHOR_LEN + 1), "message": "hi"})

        with self.assertRaises(ValueError):
            await self.store.async_add_entry({"author": "A", "message": ""})

        with self.assertRaises(ValueError):
            await self.store.async_add_entry({"author": "A", "message": "M" * (const.MAX_MESSAGE_LEN + 1)})

        with self.assertRaises(ValueError):
            await self.store.async_add_entry({"author": "A", "message": "hi", "mood": "x" * (const.MAX_MOOD_LEN + 1)})

        with self.assertRaises(ValueError):
            await self.store.async_add_entry(
                {
                    "author": "A",
                    "message": "hi",
                    "extra": {f"k{i}": "v" for i in range(const.MAX_EXTRA_ITEMS + 1)},
                }
            )

        long_val = "A" * const.MAX_EXTRA_VAL_LEN
        klo_entry = await self.store.async_add_entry(
            {
                "author": "Klo-Poet",
                "message": "Akustik war top",
                "extra": {
                    "Sitzungsdauer": "2–5 min (Standard)",
                    "Bewertung": "🧻🧻🧻🧻🧻 (5/5 Luxus)",
                    "Song": "Bohemian Rhapsody",
                    "Akustik": "Ich habe vorsorglich laut gehustet",
                    "Vergessen": long_val,
                    "Ausrede": "Ich suche nur meine Kontaktlinse",
                },
            }
        )
        self.assertEqual(len(klo_entry["extra"]), 6)
        self.assertEqual(klo_entry["extra"]["Vergessen"], long_val)

        entry = await self.store.async_add_entry(
            {"author": "Al\x00ice", "message": "Hel\x00lo"}
        )
        self.assertEqual(entry["author"], "Alice")
        self.assertEqual(entry["message"], "Hello")

    async def test_drawing_and_xss_validation(self) -> None:
        for bad_drawing in (
            "javascript:alert(1)",
            "data:image/svg+xml;base64,PHN2Zz4=",
            "data:text/html;base64,PHNjcmlwdD4=",
            f"{const.DRAWING_PREFIX}not-valid-base64!!!",
            const.DRAWING_PREFIX,
        ):
            with self.assertRaises(ValueError, msg=f"Should reject {bad_drawing}"):
                await self.store.async_add_entry(
                    {"author": "Eve", "message": "test", "drawing": bad_drawing}
                )

        oversized_b64 = base64.b64encode(b"0" * const.MAX_DRAWING_BYTES).decode("ascii")
        with self.assertRaises(ValueError):
            await self.store.async_add_entry(
                {
                    "author": "Eve",
                    "message": "test",
                    "drawing": f"{const.DRAWING_PREFIX}{oversized_b64}",
                }
            )

        empty_drawing = await self.store.async_add_entry(
            {"author": "Eve", "message": "test", "drawing": ""}
        )
        self.assertIsNone(empty_drawing["drawing"])

    async def test_concurrent_writes_do_not_lose_entries(self) -> None:
        await asyncio.gather(
            *[
                self.store.async_add_entry({"author": f"User {i}", "message": f"Msg {i}"})
                for i in range(15)
            ]
        )
        reloaded = GuestbookStore(file_path=self.store_path, theme="toilet")
        await reloaded.async_load()
        self.assertEqual(len(await reloaded.async_get_entries()), 15)


if __name__ == "__main__":
    unittest.main()
