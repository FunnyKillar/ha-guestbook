"""Import helper for loading guestbook modules without requiring Home Assistant."""

from __future__ import annotations

import importlib.util
from pathlib import Path
import sys
import types

ROOT = Path(__file__).resolve().parent.parent
PKG_DIR = ROOT / "custom_components" / "guestbook"


def _ensure_package() -> None:
    if "custom_components" not in sys.modules:
        cc_pkg = types.ModuleType("custom_components")
        cc_pkg.__path__ = [str(ROOT / "custom_components")]
        sys.modules["custom_components"] = cc_pkg

    if "custom_components.guestbook" not in sys.modules:
        gb_pkg = types.ModuleType("custom_components.guestbook")
        gb_pkg.__path__ = [str(PKG_DIR)]
        sys.modules["custom_components.guestbook"] = gb_pkg


def load_guestbook_module(name: str):
    """Load a submodule of custom_components.guestbook directly."""
    _ensure_package()
    full_name = f"custom_components.guestbook.{name}"
    if full_name in sys.modules:
        return sys.modules[full_name]
    spec = importlib.util.spec_from_file_location(full_name, PKG_DIR / f"{name}.py")
    if spec is None or spec.loader is None:
        raise ImportError(f"Cannot load {full_name}")
    module = importlib.util.module_from_spec(spec)
    sys.modules[full_name] = module
    spec.loader.exec_module(module)
    return module
