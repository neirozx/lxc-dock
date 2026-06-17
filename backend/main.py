#!/usr/bin/env python3
"""LXC Dashboard — Modular FastAPI Application.

Serves a React + Vite frontend (built to frontend/dist/) with SPA routing.
API modules are loaded from modules/.
"""
import os
import sys
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root (one level up from backend/)
_HERE = Path(__file__).parent
_DOTENV = _HERE.parent / ".env"
if _DOTENV.exists():
    load_dotenv(_DOTENV)
    print(f"  ✓ Loaded config from {_DOTENV}")

_HERE = Path(__file__).parent
if str(_HERE) not in sys.path:
    sys.path.insert(0, str(_HERE))

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
import uvicorn

BACKEND = Path(__file__).parent
# Frontend build output (Vite builds to frontend/dist/)
FRONTEND = BACKEND.parent / "frontend" / "dist"

# Module registry
MODULE_REGISTRY: list[dict] = []


def create_app() -> FastAPI:
    app = FastAPI(title="LXC Dock", version="2.0.0")

    # ── API Modules ──
    module_names = ["monitoring", "containers", "terminal", "snapshots", "logs", "images", "files"]
    for mod_name in module_names:
        mod = __import__(f"modules.{mod_name}", fromlist=["init_app"])
        if hasattr(mod, "init_app"):
            meta = mod.init_app(app)
            if meta:
                MODULE_REGISTRY.append(meta)
                print(f"  ✓ Loaded module: {meta['display_name']}")

    @app.get("/api/modules")
    async def module_list():
        return {"modules": MODULE_REGISTRY}

    # ── Static Frontend (SPA) ──
    if FRONTEND.is_dir():
        # Serve static assets from the Vite build
        app.mount("/assets", StaticFiles(directory=str(FRONTEND / "assets")), name="assets")

        # SPA catch-all: serve index.html for any non-API route
        @app.get("/{full_path:path}")
        async def serve_spa(full_path: str):
            # Don't interfere with API routes
            if full_path.startswith("api/"):
                from fastapi.responses import JSONResponse
                return JSONResponse({"error": "Not Found"}, status_code=404)
            index_path = FRONTEND / "index.html"
            if index_path.exists():
                return FileResponse(str(index_path))
            return FileResponse(str(FRONTEND / "index.html"))
    else:
        # Fallback: old static/ directory
        static = BACKEND / "static"
        app.mount("/static", StaticFiles(directory=str(static)), name="static")

        @app.get("/")
        async def index():
            return FileResponse(static / "index.html")

        print(f"  ⚠ Frontend build not found at {FRONTEND}")
        print(f"  ⚠ Run: cd frontend && npm run build")

    return app


app = create_app()

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8080))
    host = os.environ.get("HOST", "0.0.0.0")
    workers = int(os.environ.get("WORKERS", "4"))
    print(f"\n🌐 LXC Dock → http://{host}:{port} ({workers} workers)")
    uvicorn.run("main:app", host=host, port=port, workers=workers, log_level="info", reload=False)
