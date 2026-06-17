"""
Terminal module — interactive WebSocket terminal via asyncssh.

Gives each user a real interactive shell session (SSH shell mode, not exec).
No subprocesses, no thread pools, no sshpass — pure async I/O.

Feels like: "I'm sitting inside this container with a real bash prompt"
Not like: "I ran a command and got output"
"""
import asyncio
import json
import os
import shlex
import time
from contextlib import suppress

import asyncssh

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

router = APIRouter(tags=["terminal"])

SSH_HOST = os.environ.get("LXC_HOST", "200.1.1.1")
SSH_USER = os.environ.get("LXC_USER", "root")
SSH_PASS = os.environ.get("LXC_PASS", "")

# ── Connection pool ──────────────────────────────────────────────────
_ssh_conn: asyncssh.SSHClient | None = None
_conn_lock = asyncio.Lock()


async def _get_connection() -> asyncssh.SSHClient:
    """Get or reuse a persistent SSH connection to the LXC host."""
    global _ssh_conn
    async with _conn_lock:
        if _ssh_conn is None or _ssh_conn.is_closed():
            _ssh_conn = await asyncssh.connect(
                SSH_HOST,
                username=SSH_USER,
                password=SSH_PASS,
                known_hosts=None,
                client_keys=None,
                keepalive_interval=15,
                keepalive_count_max=3,
            )
        return _ssh_conn


async def _close_connection():
    """Close the persistent SSH connection."""
    global _ssh_conn
    async with _conn_lock:
        if _ssh_conn and not _ssh_conn.is_closed():
            _ssh_conn.close()
            with suppress(asyncio.TimeoutError):
                await _ssh_conn.wait_closed()
        _ssh_conn = None


# ── WebSocket Terminal Handler ──────────────────────────────────────


@router.websocket("/api/ws/host")
async def host_terminal_ws(websocket: WebSocket):
    """
    WebSocket → asyncssh interactive shell → LXC HOST (localhost).

    No 'lxc exec' wrapper — just a plain shell on the host machine.
    Same protocol as terminal_ws.
    """
    await websocket.accept()
    writer = reader_out = reader_err = None
    conn = None
    readers_done = False

    try:
        conn = await _get_connection()
        writer, reader_out, reader_err = await conn.open_session(
            term_type="xterm-256color",
            term_size=(80, 24, 0, 0),
            command="env TERM=xterm-256color bash",
        )

        async def ssh_reader():
            nonlocal readers_done
            try:
                while not readers_done:
                    try:
                        data = await asyncio.wait_for(reader_out.read(65536), timeout=60)
                        if data:
                            try:
                                await websocket.send_text(data)
                            except Exception:
                                break
                        else:
                            break
                    except asyncio.TimeoutError:
                        continue
                    except Exception:
                        break
                if not readers_done:
                    try:
                        async for data in reader_err:
                            if data:
                                try:
                                    await websocket.send_text(data)
                                except Exception:
                                    break
                    except Exception:
                        pass
            except Exception:
                pass
            finally:
                readers_done = True
                with suppress(Exception):
                    await websocket.close()

        reader_task = asyncio.create_task(ssh_reader())

        try:
            while True:
                msg = await websocket.receive()
                if msg.get("type") == "websocket.disconnect":
                    break
                if "text" in msg:
                    text = msg["text"]
                    try:
                        payload = json.loads(text)
                        ptype = payload.get("type", "")
                        if ptype == "resize":
                            rows = int(payload.get("rows", 24))
                            cols = int(payload.get("cols", 80))
                            chan = writer.get_extra_info("channel")
                            if chan:
                                chan.change_window_size(rows, cols, 0, 0)
                        elif ptype == "input":
                            data_str = payload.get("data", "")
                            if data_str:
                                writer.write(data_str)
                        else:
                            writer.write(text)
                    except json.JSONDecodeError:
                        writer.write(text)
                elif "bytes" in msg:
                    writer.write(msg["bytes"].decode("utf-8", errors="replace"))
        except WebSocketDisconnect:
            pass
        except Exception:
            pass
        finally:
            readers_done = True
            reader_task.cancel()
            with suppress(asyncio.CancelledError, Exception):
                await reader_task
    except asyncssh.Error as e:
        with suppress(Exception):
            await websocket.send_json({"error": f"SSH Error: {e}"})
    except Exception as e:
        with suppress(Exception):
            await websocket.send_json({"error": str(e)})
    finally:
        if writer and not writer.is_closing():
            writer.close()
            with suppress(asyncio.TimeoutError, OSError):
                await writer.wait_closed()


@router.websocket("/api/ws/terminal/{name}")
async def terminal_ws(websocket: WebSocket, name: str):
    """
    WebSocket ↔ asyncssh interactive shell → LXC container.

    Uses SSH exec mode WITH PTY (term_type=) so it behaves exactly like
    opening a terminal emulator and typing 'lxc exec container -- bash'.

    Protocol (xterm.js compatible):
      Client → Server:  JSON {"type":"input","data":"..."}
                         JSON {"type":"resize","rows":N,"cols":N}
      Server → Client:  Raw terminal output (text frames)
    """
    await websocket.accept()
    writer = reader_out = reader_err = None
    conn = None
    readers_done = False

    try:
        conn = await _get_connection()

        # ── Open interactive session (exec + PTY) ──
        # This is the SSH equivalent of:
        #   ssh -tt host "lxc exec <container> -- env TERM=xterm-256color bash"
        sanename = shlex.quote(name)
        writer, reader_out, reader_err = await conn.open_session(
            term_type="xterm-256color",
            term_size=(80, 24, 0, 0),
            command=f"lxc exec {sanename} -- env TERM=xterm-256color bash",
        )

        # ── Reader: SSH stdout → WebSocket ──
        # We read from stdout in a loop using read(65536) which yields
        # data chunks as they arrive, unlike async for which blocks until EOF.
        async def ssh_reader():
            nonlocal readers_done
            try:
                while not readers_done:
                    try:
                        data = await asyncio.wait_for(reader_out.read(65536), timeout=60)
                        if data:
                            try:
                                await websocket.send_text(data)
                            except Exception:
                                break
                        else:
                            break  # EOF
                    except asyncio.TimeoutError:
                        continue  # No data in 60s, check readers_done and continue
                    except Exception:
                        break
                # Flush stderr too (PTY merges but just in case)
                if not readers_done:
                    try:
                        async for data in reader_err:
                            if data:
                                try:
                                    await websocket.send_text(data)
                                except Exception:
                                    break
                    except Exception:
                        pass
            except Exception:
                pass
            finally:
                readers_done = True
                with suppress(Exception):
                    await websocket.close()

        reader_task = asyncio.create_task(ssh_reader())

        # ── Writer: WebSocket → SSH stdin ──
        try:
            while True:
                msg = await websocket.receive()

                if msg.get("type") == "websocket.disconnect":
                    break

                if "text" in msg:
                    text = msg["text"]
                    try:
                        payload = json.loads(text)
                        ptype = payload.get("type", "")

                        if ptype == "resize":
                            rows = int(payload.get("rows", 24))
                            cols = int(payload.get("cols", 80))
                            chan = writer.get_extra_info("channel")
                            if chan:
                                chan.change_window_size(rows, cols, 0, 0)

                        elif ptype == "input":
                            data_str = payload.get("data", "")
                            if data_str:
                                writer.write(data_str)

                        else:
                            writer.write(text)

                    except json.JSONDecodeError:
                        writer.write(text)

                elif "bytes" in msg:
                    writer.write(msg["bytes"].decode("utf-8", errors="replace"))

        except WebSocketDisconnect:
            pass
        except Exception:
            pass
        finally:
            readers_done = True
            reader_task.cancel()
            with suppress(asyncio.CancelledError, Exception):
                await reader_task

    except asyncssh.Error as e:
        with suppress(Exception):
            await websocket.send_json({"error": f"SSH Error: {e}"})
    except Exception as e:
        with suppress(Exception):
            await websocket.send_json({"error": str(e)})
    finally:
        if writer and not writer.is_closing():
            writer.close()
            with suppress(asyncio.TimeoutError, OSError):
                await writer.wait_closed()


def init_app(app):
    """Register terminal module with the FastAPI app."""

    @app.on_event("startup")
    async def _startup():
        try:
            await _get_connection()
            print("  ✓ SSH connection to LXC host established (asyncssh)")
        except Exception as e:
            print(f"  ⚠ SSH connection failed: {e}")
            print(f"  ⚠ Terminal will retry on first connection")

    @app.on_event("shutdown")
    async def _shutdown():
        await _close_connection()
        print("  ✓ SSH connection closed")

    app.include_router(router)
    return {
        "name": "terminal",
        "display_name": "Terminal",
        "icon": "terminal",
        "description": "Interactive shell into any container (asyncssh)",
    }
