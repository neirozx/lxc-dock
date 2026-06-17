"""Core SSH connection layer — handles all communication with the LXC host."""
import json
import os
import shlex
import subprocess

# ── Config from environment ──
_LXC_HOST = os.environ.get("LXC_HOST", "200.1.1.1")
_LXC_USER = os.environ.get("LXC_USER", "root")
_LXC_PASS = os.environ.get("LXC_PASS", "")
_SSH_OPTS = "-o StrictHostKeyChecking=no -o ConnectTimeout=10 -o ServerAliveInterval=30"

SSH_HOST = f"{_LXC_USER}@{_LXC_HOST}"
SSH_PASS = _LXC_PASS
SSH_OPTS = _SSH_OPTS


def run(cmd_str: str, timeout: int = 30) -> dict:
    """Run a command on the remote host via SSH and return parsed output."""
    full_cmd = (
        f'sshpass -p {shlex.quote(SSH_PASS)} '
        f'ssh {SSH_OPTS} {SSH_HOST} -- {shlex.quote(cmd_str)}'
    )
    try:
        result = subprocess.run(
            full_cmd,
            shell=True,
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        return {
            "stdout": result.stdout,
            "stderr": result.stderr,
            "returncode": result.returncode,
            "success": result.returncode == 0,
        }
    except subprocess.TimeoutExpired:
        return {"stdout": "", "stderr": "Command timed out", "returncode": -1, "success": False}
    except Exception as e:
        return {"stdout": "", "stderr": str(e), "returncode": -1, "success": False}


def run_json(cmd_str: str, timeout: int = 30) -> dict:
    """Run SSH command and parse JSON output."""
    result = run(cmd_str, timeout)
    if not result["success"]:
        return {"error": result["stderr"]}
    try:
        return json.loads(result["stdout"])
    except json.JSONDecodeError:
        return {"error": "Failed to parse JSON output", "raw": result["stdout"]}


def _parse_memory(val: str) -> int:
    """Parse memory string like '2GiB', '512MB' to bytes."""
    val = val.strip().upper()
    multiplier = 1
    if val.endswith("GIB"):
        multiplier = 1024 ** 3
        val = val[:-3].strip()
    elif val.endswith("GB"):
        multiplier = 1000 ** 3
        val = val[:-2].strip()
    elif val.endswith("MIB"):
        multiplier = 1024 ** 2
        val = val[:-3].strip()
    elif val.endswith("MB"):
        multiplier = 1000 ** 2
        val = val[:-2].strip()
    try:
        return int(float(val) * multiplier)
    except ValueError:
        return 0


def format_bytes(b):
    """Format bytes to human readable."""
    if not b:
        return "0B"
    for unit in ["B", "KB", "MB", "GB", "TB"]:
        if b < 1024:
            return f"{b:.1f}{unit}"
        b /= 1024
    return f"{b:.1f}PB"
