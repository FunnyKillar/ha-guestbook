"""Config flow for the Guestbook integration."""

from __future__ import annotations

from typing import Any

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult
import voluptuous as vol

from .const import (
    CONF_PORT,
    CONF_SUBTITLE,
    CONF_THEME,
    CONF_TITLE,
    DEFAULT_PORT,
    DEFAULT_SUBTITLE,
    DEFAULT_THEME,
    DEFAULT_TITLE,
    DOMAIN,
    MAX_PORT,
    MIN_PORT,
    THEMES,
)


class GuestbookConfigFlow(ConfigFlow, domain=DOMAIN):
    """Handle a config flow for Guestbook."""

    VERSION = 1

    async def async_step_user(
        self, user_input: dict[str, Any] | None = None
    ) -> ConfigFlowResult:
        """Handle the initial setup step."""
        if self._async_current_entries():
            return self.async_abort(reason="already_configured")

        if user_input is not None:
            return self.async_create_entry(
                title=user_input[CONF_TITLE],
                data=user_input,
            )

        schema = vol.Schema(
            {
                vol.Required(CONF_THEME, default=DEFAULT_THEME): vol.In(THEMES),
                vol.Required(CONF_PORT, default=DEFAULT_PORT): vol.All(
                    vol.Coerce(int), vol.Range(min=MIN_PORT, max=MAX_PORT)
                ),
                vol.Required(CONF_TITLE, default=DEFAULT_TITLE): str,
                vol.Required(CONF_SUBTITLE, default=DEFAULT_SUBTITLE): str,
            }
        )
        return self.async_show_form(step_id="user", data_schema=schema)
