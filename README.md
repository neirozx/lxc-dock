# 🐳 LXC Dock

A web-based desktop interface for managing **LXC/LXD containers**. Features a Windows 11–inspired desktop with floating windows, taskbar, and start menu — all in your browser.

![Desktop Overview](.github/assets/screenshot-desktop.png)
*Desktop with app grid, taskbar, and start menu*

![Container Manager in Action](.github/assets/screenshot-containers.png)
*Multiple windows: Container Manager, System Monitor, and Snapshots Manager*

## ✨ Features

![React](https://img.shields.io/badge/React-18-61dafb)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115-009688)

| Module | Description |
|--------|-------------|
| **Container Manager** | List, start, stop, restart, exec into containers |
| **Create Container** | Wizard-based container creation with resource limits |
| **Terminal** | Interactive WebSocket SSH terminal via asyncssh |
| **File Manager** | Browse/read/write files (host + containers) |
| **System Monitor** | CPU, memory, disk, network overview |
| **Snapshots Manager** | Create, restore, delete container snapshots |
| **Log Viewer** | Real-time journalctl logs |
| **Image Manager** | Browse cached images, pull from remotes |

## 🚀 Quick Start

### Prerequisites

- Python 3.11+
- Node.js 18+
- LXC/LXD installed on host machine
- `sshpass` installed (`apt install sshpass`)

### 1. Setup Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
```

### 2. Configure

```bash
cp .env.example .env
# Edit .env with your LXC host details
```

### 3. Build Frontend

```bash
cd frontend
npm install
npm run build
```

### 4. Run

```bash
cd ../backend
python main.py
```

Open http://localhost:8080 in your browser.

### Production (systemd)

```bash
# Edit the service file with your env vars
nano /etc/systemd/system/lxc-dashboard.service
systemctl daemon-reload
systemctl enable lxc-dashboard
systemctl start lxc-dashboard
```

## ⚙️ Configuration

All configuration is via environment variables (or `.env` file):

| Variable | Default | Description |
|----------|---------|-------------|
| `LXC_HOST` | `200.1.1.1` | LXC host IP or hostname |
| `LXC_USER` | `root` | SSH username |
| `LXC_PASS` | *(empty)* | SSH password |
| `HOST` | `0.0.0.0` | Dashboard listen address |
| `PORT` | `8080` | Dashboard port |
| `WORKERS` | `4` | Uvicorn worker count |

## 🏗️ Project Structure

```
├── backend/
│   ├── main.py           # FastAPI app entry point
│   ├── core/
│   │   ├── __init__.py   # SSH connection layer
│   │   └── lxc.py        # LXC CLI wrapper
│   └── modules/
│       ├── containers.py
│       ├── files.py
│       ├── images.py
│       ├── logs.py
│       ├── monitoring.py
│       ├── snapshots.py
│       └── terminal.py    # WebSocket terminal
├── frontend/
│   ├── src/
│   │   ├── apps/         # App components
│   │   ├── components/   # Desktop, Window, Taskbar
│   │   └── store/        # WindowManager state
│   └── vite.config.ts
├── .env.example
└── .gitignore
```

## 📝 Notes

- The frontend uses **relative API URLs** — no hardcoded hostnames.
- The Terminal uses **asyncssh** for persistent SSH connections (no subprocess per connection).
- File operations on both host and containers are done via **Python scripts piped over SSH**.
- Tested on Ubuntu 22.04/24.04 with LXD 5.x.

## 📄 License

MIT
