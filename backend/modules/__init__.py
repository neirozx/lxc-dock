"""Module registry — auto-discovers and registers all feature modules.

Each module exports an `init_app(app)` function that registers
its routes and WebSocket handlers on the FastAPI instance.
"""

from typing import Callable
from fastapi import FastAPI

# Module registry: (name, display_name, icon, description)
REGISTRY: list[dict] = []


def register(app: FastAPI, mod: Callable):
    """Import a module and call its init_app(), then register metadata."""
    meta = mod.init_app(app)
    if meta:
        REGISTRY.append(meta)
