"""Monitoring module — host system info + container resource overview."""
from fastapi import APIRouter
from core import run
from core.lxc import list_all, format_bytes

router = APIRouter(tags=["monitoring"])


@router.get("/api/host")
async def host_info():
    """Get host system information from the LXC server."""
    mem_res = run("free -b | head -3")
    host_mem = {}
    if mem_res["success"]:
        lines = mem_res["stdout"].strip().split("\n")
        if len(lines) >= 2:
            parts = lines[1].split()
            if len(parts) >= 3:
                host_mem = {
                    "total": int(parts[1]),
                    "used": int(parts[2]),
                    "available": int(parts[6]) if len(parts) > 6 else 0,
                }

    cpu_res = run("nproc")
    cpus = 0
    if cpu_res["success"] and cpu_res["stdout"].strip():
        cpus = int(cpu_res["stdout"].strip())

    load_res = run("cat /proc/loadavg | cut -d' ' -f1-3")
    load = load_res["stdout"].strip().split() if load_res["success"] and load_res["stdout"].strip() else []

    disk_res = run("df -h / | tail -1")
    host_disk = {}
    if disk_res["success"]:
        parts = disk_res["stdout"].split()
        if len(parts) >= 6:
            host_disk = {
                "size": parts[1], "used": parts[2],
                "available": parts[3], "usage_percent": parts[4],
            }

    hostname_res = run("hostname")
    hostname = hostname_res.get("stdout", "").strip() if hostname_res["success"] else ""

    containers = list_all()
    total = len(containers.get("containers", []))
    running = sum(1 for c in containers.get("containers", []) if c["status"] == "Running")
    stopped = total - running

    return {
        "hostname": hostname,
        "cpus": cpus,
        "load_average": load,
        "memory": host_mem,
        "disk": host_disk,
        "containers": {"total": total, "running": running, "stopped": stopped},
    }


def init_app(app):
    app.include_router(router)
    return {
        "name": "monitoring",
        "display_name": "Monitoring",
        "icon": "activity",
        "description": "Host & container resource overview",
    }
