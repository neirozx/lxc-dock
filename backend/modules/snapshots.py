"""Snapshots module — create, list, restore, delete container snapshots."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from core.lxc import list_snapshots, create_snapshot, restore_snapshot, delete_snapshot

router = APIRouter(tags=["snapshots"])


class SnapshotCreate(BaseModel):
    name: str


@router.get("/api/containers/{name}/snapshots")
async def api_list_snapshots(name: str):
    """List all snapshots for a container."""
    result = list_snapshots(name)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.post("/api/containers/{name}/snapshots")
async def api_create_snapshot(name: str, body: SnapshotCreate):
    """Create a new snapshot for a container."""
    result = create_snapshot(name, body.name)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"status": "ok", "message": f"Snapshot '{body.name}' created"}


@router.post("/api/snapshots/{container}/{snapshot}/restore")
async def api_restore_snapshot(container: str, snapshot: str):
    """Restore a container from a snapshot."""
    result = restore_snapshot(container, snapshot)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {
        "status": "ok",
        "message": f"Container '{container}' restored from '{snapshot}'",
    }


@router.delete("/api/snapshots/{container}/{snapshot}")
async def api_delete_snapshot(container: str, snapshot: str):
    """Delete a snapshot."""
    result = delete_snapshot(container, snapshot)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"status": "ok", "message": f"Snapshot '{snapshot}' deleted"}


def init_app(app):
    app.include_router(router)
    return {
        "name": "snapshots",
        "display_name": "Snapshots",
        "icon": "camera",
        "description": "Create, restore, and delete container snapshots",
    }
