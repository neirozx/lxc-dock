"""Core LXC operations — wraps lxc CLI commands."""
import shlex
import base64
import json as _json_mod
from . import run, run_json, _parse_memory, format_bytes


def list_all():
    """List all containers with essential metrics."""
    data = run_json("lxc list --format=json --all-projects")
    if isinstance(data, dict) and "error" in data:
        return {"error": data.get("error"), "containers": []}

    containers = []
    for c in data if isinstance(data, list) else []:
        state = c.get("state") or {}
        config = c.get("config") or {}
        devices = c.get("expanded_devices") or {}
        mem_limit = _parse_memory(config.get("limits.memory", ""))
        cpu_limit = config.get("limits.cpu", "")

        # Get IPs
        ips = []
        for iface_data in (state.get("network") or {}).values():
            for addr in iface_data.get("addresses", []):
                if addr.get("family") == "inet" and addr.get("address") != "127.0.0.1":
                    ips.append(addr["address"])

        mem_state = state.get("memory") or {}
        mem_usage = mem_state.get("usage", 0) or 0
        mem_total = mem_state.get("total", 0) or mem_limit
        cpu_state = state.get("cpu") or {}

        containers.append({
            "name": c["name"],
            "status": c["status"],
            "status_code": c.get("status_code", 0),
            "ips": ips,
            "architecture": c.get("architecture", ""),
            "pid": state.get("pid", 0),
            "processes": state.get("processes", 0),
            "memory": {
                "usage": mem_usage,
                "total": mem_total,
                "usage_percent": round(mem_usage / mem_total * 100, 1) if mem_total else 0,
            },
            "cpu": {
                "usage": cpu_state.get("usage", 0) if isinstance(cpu_state, dict) else 0,
                "limit": cpu_limit,
            },
            "network": _summarize_network(state.get("network") or {}),
            "disk": devices.get("root", {}).get("pool", ""),
            "snapshots": len(c.get("snapshots") or []),
        })

    containers.sort(key=lambda x: (0 if x["status"] == "Running" else 1, x["name"]))
    return {"containers": containers}


def get_detail(name: str):
    """Get detailed info for a single container."""
    data = run_json(f"lxc list --format=json {shlex.quote(name)}")
    if isinstance(data, dict) and "error" in data:
        return {"error": data["error"]}
    if not data or not isinstance(data, list) or len(data) == 0:
        return {"error": f"Container '{name}' not found"}

    c = data[0]
    state = c.get("state") or {}
    config = c.get("config") or {}
    expanded_config = c.get("expanded_config") or {}

    # Disk from inside container
    disk_result = run(f"lxc exec {shlex.quote(name)} -- df -h / 2>/dev/null | tail -1")
    disk_info = {}
    if disk_result["success"] and disk_result["stdout"].strip():
        parts = disk_result["stdout"].split()
        if len(parts) >= 6:
            disk_info = {
                "filesystem": parts[0], "size": parts[1], "used": parts[2],
                "available": parts[3], "usage_percent": parts[4], "mounted": parts[5],
            }

    # Uptime
    uptime_result = run(f"lxc exec {shlex.quote(name)} -- cat /proc/uptime 2>/dev/null")
    uptime_seconds = 0
    if uptime_result["success"] and uptime_result["stdout"].strip():
        try:
            uptime_seconds = float(uptime_result["stdout"].split()[0])
        except (ValueError, IndexError):
            pass

    # Load
    load_result = run(f"lxc exec {shlex.quote(name)} -- cat /proc/loadavg 2>/dev/null")
    load_avg = load_result["stdout"].split()[:3] if load_result["success"] and load_result["stdout"].strip() else []

    mem_state = state.get("memory") or {}
    mem_usage = mem_state.get("usage", 0) or 0
    mem_total = mem_state.get("total", 0) or 0
    cpu_state = state.get("cpu") or {}

    return {
        "name": c["name"],
        "status": c["status"],
        "architecture": c.get("architecture", ""),
        "created_at": c.get("created_at", ""),
        "last_used_at": c.get("last_used_at", ""),
        "ephemeral": c.get("ephemeral", False),
        "profiles": c.get("profiles", []),
        "pid": state.get("pid", 0),
        "processes": state.get("processes", 0),
        "uptime_seconds": uptime_seconds,
        "load_average": load_avg,
        "memory": {
            "usage": mem_usage,
            "usage_human": format_bytes(mem_usage),
            "total": mem_total,
            "total_human": format_bytes(mem_total) if mem_total else "0B",
            "usage_peak": mem_state.get("usage_peak", 0),
            "swap_usage": mem_state.get("swap_usage", 0),
        },
        "cpu": {
            "usage": cpu_state.get("usage", 0) if isinstance(cpu_state, dict) else 0,
            "limit": config.get("limits.cpu", "unlimited"),
        },
        "network": state.get("network") or {},
        "disk": disk_info,
        "snapshots": len(c.get("snapshots") or []),
        "config": {
            k: v for k, v in expanded_config.items()
            if k.startswith("limits.") or k.startswith("security.") or k == "boot.autostart"
        },
    }


def exec_cmd(name: str, command: str) -> dict:
    """Execute a command inside a container."""
    return run(f"lxc exec {shlex.quote(name)} -- {command}", timeout=60)


def start(name: str) -> dict:
    return run(f"lxc start {shlex.quote(name)}", timeout=60)


def stop(name: str) -> dict:
    return run(f"lxc stop {shlex.quote(name)}", timeout=60)


def restart(name: str) -> dict:
    return run(f"lxc restart {shlex.quote(name)}", timeout=120)


def create_container(name: str, image_ref: str, start_after: bool = False,
                     cpu: str | None = None, memory: str | None = None, disk: str | None = None) -> dict:
    """Create a new container from an image reference with optional resource limits."""
    config_flags = ""
    if cpu:
        config_flags += f" -c limits.cpu={shlex.quote(cpu)}"
    if memory:
        config_flags += f" -c limits.memory={shlex.quote(memory)}"
    if disk:
        config_flags += f" -d root,size={shlex.quote(disk)}"
    cmd = f"lxc init {shlex.quote(image_ref)} {shlex.quote(name)}{config_flags}"
    result = run(cmd, timeout=120)
    if not result["success"]:
        return {"error": result["stderr"]}
    if start_after:
        start_res = run(f"lxc start {shlex.quote(name)}", timeout=60)
        if not start_res["success"]:
            return {"error": start_res["stderr"]}
    return {"status": "ok", "name": name, "image": image_ref, "started": start_after,
            "config": {"cpu": cpu, "memory": memory, "disk": disk}}


def list_snapshots(name: str) -> dict:
    """List all snapshots for a container."""
    data = run_json(f"lxc list --format=json {shlex.quote(name)}")
    if isinstance(data, dict) and "error" in data:
        return {"error": data["error"]}
    if not data or not isinstance(data, list) or len(data) == 0:
        return {"error": f"Container '{name}' not found"}

    c = data[0]
    raw_snaps = c.get("snapshots") or []
    snapshots = []
    for s in raw_snaps:
        snapshots.append({
            "name": s.get("name", ""),
            "created_at": s.get("created_at", ""),
            "stateful": s.get("stateful", False),
            "size": s.get("size", -1),
        })
    return {"snapshots": snapshots}


def create_snapshot(name: str, snapshot_name: str) -> dict:
    """Create a snapshot of a container."""
    return run(f"lxc snapshot {shlex.quote(name)} {shlex.quote(snapshot_name)}", timeout=60)


def restore_snapshot(name: str, snapshot_name: str) -> dict:
    """Restore a container from a snapshot."""
    return run(f"lxc restore {shlex.quote(name)} {shlex.quote(snapshot_name)}", timeout=120)


def delete_snapshot(name: str, snapshot_name: str) -> dict:
    """Delete a snapshot."""
    return run(f"lxc delete {shlex.quote(name)}/{shlex.quote(snapshot_name)}", timeout=60)


def get_logs(name: str, lines: int = 100) -> dict:
    """Get recent journalctl logs from a container."""
    return run(
        f"lxc exec {shlex.quote(name)} -- journalctl -n {lines} --no-pager --output=short 2>&1",
        timeout=30,
    )


def list_images() -> dict:
    """List all cached container images."""
    data = run_json("lxc image list --format=json")
    if isinstance(data, dict) and "error" in data:
        return {"error": data["error"]}
    images = []
    for img in data if isinstance(data, list) else []:
        aliases = [a["name"] for a in img.get("aliases") or []]
        images.append({
            "fingerprint": img.get("fingerprint", "")[:12],  # short hash
            "aliases": aliases,
            "architecture": img.get("architecture", ""),
            "type": img.get("type", ""),
            "size": img.get("size", 0),
            "created_at": img.get("created_at", ""),
            "public": img.get("public", False),
            "properties": img.get("properties", {}),
        })
    return {"images": images}


def delete_image(fingerprint: str) -> dict:
    """Delete a cached image by fingerprint or alias."""
    return run(f"lxc image delete {shlex.quote(fingerprint)}", timeout=30)


def list_remotes() -> dict:
    """List configured LXC image remotes."""
    data = run_json("lxc remote list --format=json")
    if isinstance(data, dict) and "error" in data:
        return {"error": data["error"]}
    remotes = []
    for name, info in (data or {}).items():
        remotes.append({
            "name": name,
            "url": info.get("Addr", ""),
            "protocol": info.get("Protocol", ""),
            "public": info.get("Public", False),
        })
    return {"remotes": remotes}


def pull_image(remote: str, image: str, alias: str = "") -> dict:
    """Pull an image from a remote to local."""
    cmd = f"lxc image copy {shlex.quote(remote)}:{shlex.quote(image)} local: --quiet"
    if alias:
        cmd += f" --alias {shlex.quote(alias)}"
    return run(cmd, timeout=300)


def list_remote_images(remote: str, search: str = "", sort: str = "name") -> dict:
    """List all images from a remote, grouped by version.

    Grouping collapses fingerprint-level entries into named groups
    (e.g. '24.04' with variants for each arch/type, 'alpine/3.21' etc).

    sort: 'name' | 'version' | 'arch'
    """
    raw = run_json(f"lxc image list {shlex.quote(remote)}: --format=json", timeout=60)
    if isinstance(raw, dict) and "error" in raw:
        return {"error": raw["error"]}

    # ── 1st pass: analyze alias structure ──
    # Determine whether the remote follows the ubuntu convention (version/arch)
    # or the images: convention (distro/version/variant)
    arch_names = {"arm64", "armhf", "i386", "amd64", "x86_64", "aarch64", "armv7l", "i686", "s390x", "ppc64el", "riscv64"}

    groups: dict[str, dict] = {}
    for img in raw if isinstance(raw, list) else []:
        raw_aliases = img.get("aliases") or []
        if not raw_aliases:
            continue
        primary = raw_aliases[0]["name"]
        parts = primary.split("/")

        # Determine group key
        if len(parts) == 1:
            # Single part: e.g. "24.04" → group by "24.04"
            group_key = parts[0]
        elif len(parts) >= 2 and parts[1] not in arch_names:
            # Multi-part with version: e.g. "alpine/3.21/default" → group by "alpine/3.21"
            group_key = f"{parts[0]}/{parts[1]}"
        else:
            # Multi-part with arch suffix: e.g. "24.04/arm64" → group by "24.04"
            group_key = parts[0]

        distro = parts[0]

        if group_key not in groups:
            groups[group_key] = {
                "name": group_key,
                "distro": distro,
                "variants": [],
            }

        arch = img.get("architecture", "")
        typ = img.get("type", "")
        size = img.get("size", 0)

        # Deduplicate variants within a group
        var_key = f"{arch}|{typ}"
        if not any(v["key"] == var_key for v in groups[group_key]["variants"]):
            groups[group_key]["variants"].append({
                "key": var_key,
                "alias": primary,
                "architecture": arch,
                "type": typ,
                "size": size,
            })

    # Convert to sorted list
    result = list(groups.values())
    # Remove internal key
    for g in result:
        for v in g["variants"]:
            del v["key"]

    # Filter by search
    if search:
        s = search.lower()
        result = [g for g in result if s in g["name"].lower() or s in g["distro"].lower()]

    # Sort
    if sort == "version":
        def _ver_key(g):
            parts = g["name"].split("/")
            v = parts[-1] if len(parts) > 1 else parts[0]
            try:
                return (0, *[int(x) for x in v.split(".")])
            except ValueError:
                return (1, v)
        result.sort(key=_ver_key)
    elif sort == "arch":
        def _arch_key(g):
            archs = [v["architecture"] for v in g["variants"]]
            return (archs[0] if archs else "", g["name"])
        result.sort(key=_arch_key)
    else:  # 'name'
        result.sort(key=lambda g: g["name"].lower())

    return {"groups": result, "total_groups": len(result)}


def _summarize_network(net):
    """Summarize network stats across all interfaces."""
    total_rx = total_tx = 0
    interfaces = []
    for name, iface in net.items():
        counters = iface.get("counters", {})
        rx = counters.get("bytes_received", 0)
        tx = counters.get("bytes_sent", 0)
        total_rx += rx
        total_tx += tx
        interfaces.append({
            "name": name,
            "ip": next(
                (a["address"] for a in iface.get("addresses", [])
                 if a.get("family") == "inet" and a["address"] != "127.0.0.1"),
                "",
            ),
            "state": iface.get("state", ""),
            "rx": rx, "tx": tx,
        })
    return {
        "interfaces": interfaces,
        "total_rx": total_rx,
        "total_tx": total_tx,
        "total_rx_human": format_bytes(total_rx),
        "total_tx_human": format_bytes(total_tx),
    }


# ── File Manager (Local + Container) ──

def _run_python(code: str, container: str | None = None, timeout: int = 30) -> dict:
    """Run Python code on the host or inside a container via base64 encoding."""
    b64 = base64.b64encode(code.encode()).decode()
    cmd = f"echo {b64} | base64 -d"
    if container:
        cmd += f" | lxc exec {shlex.quote(container)} -- python3"
    else:
        cmd += " | python3"
    return run_json(cmd, timeout=timeout)


_LIST_CODE = r"""
import os, json, stat, time
p = {path_quoted}
try:
    entries = []
    for e in sorted(os.listdir(p)):
        fp = os.path.join(p, e)
        try:
            s = os.lstat(fp)
            entries.append({
                'name': e,
                'is_dir': stat.S_ISDIR(s.st_mode) or (stat.S_ISLNK(s.st_mode) and os.path.isdir(fp)),
                'size': s.st_size,
                'mode': oct(s.st_mode & 0o777),
                'mtime': s.st_mtime,
            })
        except OSError:
            pass
    print(json.dumps(entries))
except Exception as x:
    print(json.dumps({'error': str(x)}))
"""


def list_files(path: str, container: str | None = None) -> dict:
    """List files in a directory on host or inside a container."""
    code = _LIST_CODE.replace("{path_quoted}", _json_mod.dumps(path))
    return _run_python(code, container)


_READ_CODE = r"""
import os, json, base64
p = {path_quoted}
try:
    with open(p, 'rb') as f:
        data = f.read()
    try:
        text = data.decode('utf-8')
        print(json.dumps({'encoding': 'text', 'content': text, 'size': len(data)}))
    except UnicodeDecodeError:
        print(json.dumps({'encoding': 'base64', 'content': base64.b64encode(data).decode(), 'size': len(data)}))
except Exception as x:
    print(json.dumps({'error': str(x)}))
"""


def read_file(path: str, container: str | None = None) -> dict:
    """Read file content (text or base64)."""
    code = _READ_CODE.replace("{path_quoted}", _json_mod.dumps(path))
    return _run_python(code, container, timeout=60)


_WRITE_CODE = r"""
import os, json, base64
p = {path_quoted}
try:
    os.makedirs(os.path.dirname(p), exist_ok=True)
    data = base64.b64decode({content_b64})
    with open(p, 'wb') as f:
        f.write(data)
    print(json.dumps({'status': 'ok', 'size': len(data)}))
except Exception as x:
    print(json.dumps({'error': str(x)}))
"""


def write_file(path: str, content_b64: str, container: str | None = None) -> dict:
    """Write file from base64-encoded content."""
    code = _WRITE_CODE.replace("{path_quoted}", _json_mod.dumps(path)).replace("{content_b64}", _json_mod.dumps(content_b64))
    return _run_python(code, container, timeout=60)


def make_dir(path: str, container: str | None = None) -> dict:
    """Create a directory."""
    quoted = shlex.quote(path)
    cmd = f"mkdir -p {quoted}"
    if container:
        cmd = f"lxc exec {shlex.quote(container)} -- {cmd}"
    return run(cmd, timeout=30)


def delete_path(path: str, container: str | None = None) -> dict:
    """Delete a file or directory."""
    quoted = shlex.quote(path)
    cmd = f"rm -rf {quoted}"
    if container:
        cmd = f"lxc exec {shlex.quote(container)} -- {cmd}"
    return run(cmd, timeout=30)


def list_archive(path: str, container: str | None = None) -> dict:
    """List contents of an archive file (zip, tar, tar.gz)."""
    code = r"""
import os, json, zipfile, tarfile
p = {path_quoted}
try:
    entries = []
    if zipfile.is_zipfile(p):
        with zipfile.ZipFile(p) as z:
            for info in z.infolist():
                entries.append({'name': info.filename, 'size': info.file_size, 'is_dir': info.is_dir()})
    elif tarfile.is_tarfile(p):
        with tarfile.open(p) as t:
            for info in t.getmembers():
                entries.append({'name': info.name, 'size': info.size, 'is_dir': info.isdir()})
    else:
        print(json.dumps({'error': 'Unknown or unsupported archive format'}))
        raise SystemExit(0)
    print(json.dumps(entries))
except Exception as x:
    print(json.dumps({'error': str(x)}))
"""
    code = code.replace("{path_quoted}", _json_mod.dumps(path))
    return _run_python(code, container, timeout=60)


def extract_archive(path: str, dest: str, container: str | None = None) -> dict:
    """Extract an archive to a destination directory."""
    code = r"""
import os, json, zipfile, tarfile
p = {path_quoted}
d = {dest_quoted}
try:
    os.makedirs(d, exist_ok=True)
    if zipfile.is_zipfile(p):
        with zipfile.ZipFile(p) as z:
            z.extractall(d)
    elif tarfile.is_tarfile(p):
        with tarfile.open(p) as t:
            t.extractall(d)
    else:
        print(json.dumps({'error': 'Unknown or unsupported archive format'}))
        raise SystemExit(0)
    print(json.dumps({'status': 'ok', 'destination': d, 'entries': len(os.listdir(d))}))
except Exception as x:
    print(json.dumps({'error': str(x)}))
"""
    code = code.replace("{path_quoted}", _json_mod.dumps(path)).replace("{dest_quoted}", _json_mod.dumps(dest))
    return _run_python(code, container, timeout=120)


def touch_file(path: str, container: str | None = None) -> dict:
    """Create an empty file (or update mtime if exists)."""
    code = r"""
import os, json
p = {path_quoted}
try:
    os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'a'):
        os.utime(p, None)
    print(json.dumps({'status': 'ok', 'path': p}))
except Exception as x:
    print(json.dumps({'error': str(x)}))
"""
    code = code.replace("{path_quoted}", _json_mod.dumps(path))
    return _run_python(code, container, timeout=30)
