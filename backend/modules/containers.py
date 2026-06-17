"""Containers module — CRUD + exec for LXC containers."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from core.lxc import list_all, get_detail, exec_cmd, start, stop, restart, create_container

router = APIRouter(tags=["containers"])


class ExecRequest(BaseModel):
    command: str


@router.get("/api/containers")
async def api_list():
    return list_all()


@router.get("/api/containers/{name}")
async def api_detail(name: str):
    result = get_detail(name)
    if "error" in result:
        raise HTTPException(status_code=404, detail=result["error"])
    return result


@router.post("/api/containers/{name}/exec")
async def api_exec(name: str, body: ExecRequest):
    if not body.command.strip():
        raise HTTPException(status_code=400, detail="No command provided")
    result = exec_cmd(name, body.command)
    return {
        "stdout": result.get("stdout", ""),
        "stderr": result.get("stderr", ""),
        "returncode": result.get("returncode", -1),
    }


@router.post("/api/containers/{name}/start")
async def api_start(name: str):
    result = start(name)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"status": "ok", "message": f"Container '{name}' started"}


@router.post("/api/containers/{name}/stop")
async def api_stop(name: str):
    result = stop(name)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"status": "ok", "message": f"Container '{name}' stopped"}


@router.post("/api/containers/{name}/restart")
async def api_restart(name: str):
    result = restart(name)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"status": "ok", "message": f"Container '{name}' restarted"}


class CreateContainerRequest(BaseModel):
    name: str
    image_ref: str
    start: bool = False
    cpu: str | None = None
    memory: str | None = None
    disk: str | None = None


@router.post("/api/containers/create")
async def api_create_container(body: CreateContainerRequest):
    result = create_container(body.name, body.image_ref, body.start, body.cpu, body.memory, body.disk)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


def init_app(app):
    app.include_router(router)
    return {
        "name": "containers",
        "display_name": "Containers",
        "icon": "box",
        "description": "List, detail, exec, start/stop/restart containers",
    }
