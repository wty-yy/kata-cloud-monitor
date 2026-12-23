<div align="center">
  <h1>Kata Cloud Monitor</h1>
  <p><strong>Zero-dependency Python 3 web dashboard and nftables ledger for pay-as-you-go cloud public egress, per-service cost attribution, and mesh peer telemetry</strong></p>
  <p><strong>🌎 English</strong>&nbsp;&nbsp;·&nbsp;&nbsp;<a href="README.zh-CN.md">🇨🇳 中文</a></p>
  <p>
    <a href="https://github.com/wty-yy/kata-portal"><img src="https://img.shields.io/badge/Kata_AI_Tool_Stack-kata--portal-2563EB?style=flat-square&logo=stackblitz&logoColor=white" alt="Kata AI Tool Stack"></a>
    <img src="https://img.shields.io/badge/OS-Linux-334155?style=flat-square&logo=linux&logoColor=white" alt="OS: Linux">
    <img src="https://img.shields.io/badge/Python-3-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python 3">
    <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-16A34A?style=flat-square" alt="License: MIT"></a>
  </p>
</div>

Part of the **Kata AI Tool Stack**, this repository provides a zero-dependency Python 3 HTTP server, kernel `nftables` traffic ledger, terminal CLI, and bilingual responsive web dashboard for tracking pay-as-you-go cloud public egress, excluding free private/VPC traffic, attributing billable bandwidth by service, and monitoring EasyTier mesh peers.

## Preview

<table>
  <tr>
    <th width="76%">Desktop</th>
    <th width="24%">Mobile</th>
  </tr>
  <tr>
    <td align="center"><img src="docs/assets/desktop-en.png" alt="Desktop dashboard preview (English)" height="420"></td>
    <td align="center"><img src="docs/assets/mobile-en.png" alt="Mobile dashboard preview (English)" height="420"></td>
  </tr>
</table>

## Features

- **Exact billable public egress accounting**: Separates private/VPC and RFC 6598 (`100.64.0.0/10`) traffic into a free `vpc-internal` bucket via a dedicated read-only `nftables` table, then persists monotonic deltas for `rustdesk-hbbr`, `rustdesk-hbbs`, `easytier`, `xray-intranet`, `ssh`, and `other` every 20 seconds across reboots.
- **Live bandwidth & multi-timeframe charts**: Samples `/proc/net/dev` every 2 seconds for a 3-minute live TX/RX curve and merges `vnstat --json` with the per-service ledger across `5m`, `24h`, `30d`, and `12m` stacked service or TX/RX views, including hourly Xray destination port and RustDesk relay tooltips.
- **Interactive 2D/3D daily traffic heatmap**: Visualizes 12 months of daily billable egress in 2D grid and orbitable 3D isometric bar views with 7 color palettes, year switching, and click-to-inspect day breakdown synced to the service table.
- **Cost & budget controls**: Computes live daily and monthly egress costs with configurable unit price (`¥/GB`), monthly budget progress bar, bandwidth cap utilization, and host uptime/memory/load telemetry.
- **Bilingual single-button UI & terminal CLI**: Supports English and Simplified Chinese (`?lang=en|zh-CN`, `localStorage`, and browser auto-detection) with a single-button `EN`/`中文` toggle, single-icon sun/moon dark/light theme toggle, responsive desktop/mobile layout, and a zero-dependency CLI summary (`src/cli.py`).

## Quick Start

Requires Python `>= 3.10` on Linux. Live historical charts, per-service accounting, and peer telemetry optionally read from `vnstat`, `nftables`, `systemd`, and `easytier-cli`.

```bash
# Clone the repository
git clone https://github.com/wty-yy/kata-cloud-monitor.git
cd kata-cloud-monitor

# Copy the example environment file and edit bind address, interface, and pricing
cp .env.example .env

# Run locally on 127.0.0.1:1111
DASH_BIND=127.0.0.1 DASH_PORT=1111 python3 src/server.py

# Print a terminal summary against a running instance
python3 src/cli.py --url http://127.0.0.1:1111
```

### Systemd & nftables Deployment

Templates in `config/nftables/` and `deploy/systemd/` run the accounting table, 20-second ledger snapshot timer, and hardened dashboard service:

```bash
# Install the read-only per-service nftables accounting table
sudo install -m 0644 config/nftables/cloud-traffic-acct.nft /etc/nftables.d/cloud-traffic-acct.nft
sudo install -m 0644 deploy/systemd/cloud-traffic-*.service deploy/systemd/cloud-traffic-ledger.timer /etc/systemd/system/

# Place host-specific settings and optional Xray target aliases outside the repo
sudo install -d -m 0755 /etc/kata-cloud-monitor /var/lib/kata-cloud-monitor
sudo cp .env.example /etc/kata-cloud-monitor/monitor.env
sudo cp config/host_aliases.example.json /etc/kata-cloud-monitor/host_aliases.json

# Enable accounting, ledger timer, and web dashboard
sudo systemctl daemon-reload
sudo systemctl enable --now cloud-traffic-acct.service cloud-traffic-ledger.timer cloud-traffic-dash.service
```

## Configuration

Configure the server, ledger collector, and CLI through environment variables (see [.env.example](.env.example)). Runtime ledgers, `.env` files, and local host alias maps remain outside git.

| Variable | Default | Description |
| --- | --- | --- |
| `DASH_BIND` | `127.0.0.1` | HTTP bind address (set to your private mesh/VPN IP in production; supports `IP_FREEBIND`) |
| `DASH_PORT` | `1111` | HTTP listening port |
| `DASH_TITLE` | `Kata Cloud Monitor` | Dashboard header title |
| `DASH_AVATAR` | `CM` | Two-character monogram badge shown in the header |
| `DASH_IFACE` | `eth0` | Primary public network interface monitored by `/proc/net/dev` and `vnstat` |
| `DASH_ET_IFACE` | `easytier0` | Mesh interface tracked for cumulative tunnel traffic |
| `DASH_PUBLIC_IP` | *(empty)* | Optional public IP label shown in the header subtitle |
| `DASH_PRICE_PER_GB` | `0.80` | Default public egress rate in CNY per GB (`1024 MB`) |
| `DASH_BANDWIDTH_MBPS` | `30` | Bandwidth cap in Mbps used for utilization bar scaling |
| `DASH_BUDGET_CNY` | `20.0` | Default monthly cost budget in CNY |
| `DASH_LEDGER_PATH` | `/var/lib/kata-cloud-monitor/service_ledger.json` | Path to the persistent per-service JSON ledger |
| `DASH_NFT_TABLE` | `cloud_traffic_acct` | Kernel `inet` nftables accounting table name |
| `LEDGER_HOST_ALIASES_PATH` | *(empty)* | Optional JSON file mapping target IPs to readable host aliases for Xray port tooltips |
| `DASH_DEMO_DATA` | *(empty)* | Optional JSON snapshot fixture path for offline demo or UI testing |
| `DASH_URL` | `http://127.0.0.1:1111` | Default server URL queried by `src/cli.py` |

## Layout & Key Endpoints

- `src/server.py`: Zero-dependency `ThreadingHTTPServer` (`IP_FREEBIND`), `/proc` & `vnstat` & `easytier-cli` collectors, and static asset serving.
- `src/ledger.py`: Monotonic `nftables` counter delta aggregator with `easytier.service` cgroupv2 reload detection and hourly Xray/RustDesk activity extraction.
- `src/cli.py`: Terminal traffic and per-service cost summary utility.
- `public/`: Build-free static frontend (`index.html`, `css/app.css`, `js/i18n.js`, `js/app.js`).
- `config/` & `deploy/`: Sanitized `nftables` accounting rules, host alias example, and `systemd` unit/timer templates.

HTTP endpoints: `GET /` (web dashboard), `GET /api/stats` (full telemetry JSON snapshot), and `GET /healthz` (`200 ok`).

---

Part of the **Kata AI Tool Stack** — see the unified portal [kata-portal](https://github.com/wty-yy/kata-portal) for the full suite.
