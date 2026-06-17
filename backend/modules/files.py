"""File Manager module — browse, read, write, mkdir, delete files (local host + LXC containers)."""
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel
from core.lxc import list_files, read_file, write_file, make_dir, delete_path, list_archive, extract_archive, touch_file

router = APIRouter(tags=["files"])


class WriteRequest(BaseModel):
    path: str
    content_b64: str
    container: str | None = None


class PathRequest(BaseModel):
    path: str
    container: str | None = None


@router.get("/api/files/list")
async def api_list_files(
    path: str = Query("/", description="Directory path"),
    container: str | None = Query(None, description="Container name (omit for local host)"),
):
    """List files in a directory (local host or container)."""
    result = list_files(path, container)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return {"entries": result}


@router.get("/api/files/read")
async def api_read_file(
    path: str = Query(..., description="File path"),
    container: str | None = Query(None, description="Container name (omit for local host)"),
):
    """Read a file's content (returns text or base64)."""
    result = read_file(path, container)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


@router.post("/api/files/write")
async def api_write_file(req: WriteRequest):
    """Write a file from base64-encoded content."""
    result = write_file(req.path, req.content_b64, req.container)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


@router.post("/api/files/mkdir")
async def api_mkdir(req: PathRequest):
    """Create a directory."""
    result = make_dir(req.path, req.container)
    if not result.get("success", True):
        raise HTTPException(status_code=500, detail=result.get("stderr", "mkdir failed"))
    return {"status": "ok", "path": req.path}


@router.delete("/api/files/delete")
async def api_delete_file(
    path: str = Query(..., description="Path to delete"),
    container: str | None = Query(None, description="Container name (omit for local host)"),
):
    """Delete a file or directory."""
    result = delete_path(path, container)
    if not result.get("success", True):
        raise HTTPException(status_code=500, detail=result.get("stderr", "delete failed"))
    return {"status": "ok", "path": path}


@router.post("/api/files/archive/info")
async def api_archive_info(req: PathRequest):
    """List contents of an archive file."""
    result = list_archive(req.path, req.container)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return {"entries": result}


class ExtractRequest(BaseModel):
    path: str
    destination: str
    container: str | None = None


@router.post("/api/files/archive/extract")
async def api_extract_archive(req: ExtractRequest):
    """Extract an archive to a destination directory."""
    result = extract_archive(req.path, req.destination, req.container)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


@router.post("/api/files/touch")
async def api_touch_file(req: PathRequest):
    """Create an empty file (touch)."""
    result = touch_file(req.path, req.container)
    if "error" in result:
        raise HTTPException(status_code=500, detail=result["error"])
    return result


def init_app(app):
    app.include_router(router)
    return {"name": "files", "display_name": "File Manager"}
