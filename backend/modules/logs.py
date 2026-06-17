"""Logs module — fetch container logs via journalctl."""
from fastapi import APIRouter, HTTPException, Query
from core.lxc import get_logs

router = APIRouter(tags=["logs"])


@router.get("/api/containers/{name}/logs")
async def api_logs(name: str, lines: int = Query(100, ge=10, le=2000)):
    """Get recent journalctl logs from a container."""
    result = get_logs(name, lines)
    if not result["success"]:
        # Container might not have journald — try dmesg as fallback
        from core.lxc import exec_cmd
        fallback = exec_cmd(name, "dmesg 2>/dev/null | tail -100")
        if fallback["success"]:
            return {"logs": fallback["stdout"], "source": "dmesg", "lines": lines}
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"logs": result["stdout"], "source": "journalctl", "lines": lines}


def init_app(app):
    app.include_router(router)
    return {
        "name": "logs",
        "display_name": "Logs",
        "icon": "file-text",
        "description": "View container logs (journalctl)",
    }
