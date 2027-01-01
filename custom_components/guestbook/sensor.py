"""Sensor platform for the Guestbook integration."""

from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import (
    CONF_ENABLED,
    CONF_PORT,
    CONF_SUBTITLE,
    CONF_TITLE,
    DOMAIN,
    PANEL_ICON,
    SIGNAL_ENTRIES_UPDATED,
    THEMES,
)
from .store import GuestbookStore


async def async_setup_entry(
    hass: HomeAssistant,
    entry: ConfigEntry,
    async_add_entities: AddEntitiesCallback,
) -> None:
    """Set up one Guestbook sensor per theme."""
    stores: dict[str, GuestbookStore] = hass.data[DOMAIN][entry.entry_id]["stores"]
    async_add_entities(
        [GuestbookEntriesSensor(entry, theme, stores[theme]) for theme in THEMES]
    )


class GuestbookEntriesSensor(SensorEntity):
    """Sensor exposing entry count and metadata for one Guestbook theme."""

    _attr_icon = PANEL_ICON

    def __init__(
        self,
        entry: ConfigEntry,
        theme: str,
        store: GuestbookStore,
    ) -> None:
        self._theme = theme
        self._store = store
        self._attr_name = f"Guestbook {theme.capitalize()} Entries"
        self._attr_unique_id = f"{entry.entry_id}_{theme}_entries"

    async def async_added_to_hass(self) -> None:
        """Subscribe to guestbook update signals."""
        self.async_on_remove(
            async_dispatcher_connect(
                self.hass,
                SIGNAL_ENTRIES_UPDATED,
                self._handle_update,
            )
        )

    @callback
    def _handle_update(self) -> None:
        """Refresh entity state when entries or config change."""
        self.async_write_ha_state()

    @property
    def native_value(self) -> int:
        """Return total number of entries for this theme."""
        return len(self._store.get_entries())

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        """Return the last 5 entries and active guestbook metadata."""
        config = self._store.get_config()
        return {
            "entries": self._store.get_entries(limit=5),
            "theme": self._theme,
            "title": config[CONF_TITLE],
            "subtitle": config[CONF_SUBTITLE],
            "port": config[CONF_PORT],
            "enabled": config[CONF_ENABLED],
        }
