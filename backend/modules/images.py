"""Images module — list, delete, and pull cached LXC images."""
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel
from core.lxc import list_images, delete_image, list_remotes, pull_image, list_remote_images

router = APIRouter(tags=["images"])


class PullRequest(BaseModel):
    remote: str
    image: str
    alias: str = ""


@router.get("/api/images")
async def api_list_images():
    """List all cached container images."""
    result = list_images()
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


@router.delete("/api/images/{fingerprint}")
async def api_delete_image(fingerprint: str):
    """Delete a cached image by fingerprint."""
    result = delete_image(fingerprint)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {"status": "ok", "message": f"Image '{fingerprint}' deleted"}


@router.get("/api/images/remotes")
async def api_list_remotes():
    """List configured LXC image remotes."""
    result = list_remotes()
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


@router.post("/api/images/pull")
async def api_pull_image(body: PullRequest):
    """Pull an image from a remote to local store."""
    result = pull_image(body.remote, body.image, body.alias)
    if not result["success"]:
        raise HTTPException(status_code=500, detail=result["stderr"])
    return {
        "status": "ok",
        "message": f"Image '{body.remote}:{body.image}' pulled successfully",
        "alias": body.alias or None,
    }


@router.get("/api/images/remotes/{remote}/images")
async def api_list_remote_images(remote: str, search: str = "", sort: str = "name"):
    """List images from a remote, grouped and sorted. sort: name | version | arch"""
    result = list_remote_images(remote, search=search, sort=sort)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


def init_app(app):
    app.include_router(router)
    return {
        "name": "images",
        "display_name": "Images",
        "icon": "layers",
        "description": "Manage cached container images",
    }
