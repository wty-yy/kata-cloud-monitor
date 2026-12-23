#!/usr/bin/env python3
"""
Kata Cloud Monitor — zero-dependency HTTP server and metrics collector.

Collects live interface rates (/proc/net/dev), host health (/proc/{uptime,loadavg,meminfo}),
historical traffic (vnStat), per-service public egress accounting (nftables ledger),
and EasyTier mesh peer telemetry, then serves the bilingual web dashboard and JSON API.
"""

from __future__ import annotations

import collections
import datetime as dt
import json
import mimetypes
import os
import signal
import socket
import subprocess
import sys
import threading
import time
from dataclasses import dataclass
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any, Mapping
from urllib.parse import unquote

REPO_ROOT = Path(__file__).resolve().parent.parent
DEFAULT_STATIC_DIR = REPO_ROOT / "public"

SAMPLE_INTERVAL = 2.0
SLOW_CACHE_TTL = 10.0
RING_MAX = 90  # 3 minutes @ 2s

# Canonical billable public egress service definitions:
# (service_id, default_en_label, default_en_desc, hex_color, has_systemd_unit)
BILLABLE_SERVICE_META: list[tuple[str, str, str, str, bool]] = [
    ("rustdesk-hbbr", "RustDesk Relay (hbbr)", "Primary egress from relayed remote desktop sessions", "#3694ff", True),
    ("rustdesk-hbbs", "RustDesk ID / Signaling (hbbs)", "ID registration and NAT traversal handshake", "#38b7bb", True),
    ("easytier", "EasyTier Mesh Hub", "Mesh node heartbeats, relay, and dashboard traffic", "#9177df", True),
    ("xray-intranet", "Xray Intranet Gateway", "Mobile client traffic routed to allowlisted LAN ports", "#ebaa64", True),
    ("ssh", "SSH Management", "Remote shell sessions and file transfers", "#22c55e", True),
    ("other", "Other Public Egress", "Remaining unclassified public internet traffic", "#737e90", False),
]

CONTENT_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".ico": "image/x-icon",
    ".woff2": "font/woff2",
}


@dataclass(frozen=True)
class ServerConfig:
    bind_host: str = "127.0.0.1"
    bind_port: int = 1111
    iface: str = "eth0"
    et_iface: str = "easytier0"
    public_ip: str = ""
    title: str = "Kata Cloud Monitor"
    avatar: str = "CM"
    badge: str = ""
    nft_table: str = "cloud_traffic_acct"
    price_per_gb: float = 0.80
    bandwidth_limit_mbps: float = 30.0
    default_budget_cny: float = 20.0
    ledger_path: Path = Path("/var/lib/kata-cloud-monitor/service_ledger.json")
    static_dir: Path = DEFAULT_STATIC_DIR
    easytier_cli: str = "/usr/local/bin/easytier-cli"
    demo_data_path: Path | None = None


def load_config(environ: Mapping[str, str] | None = None) -> ServerConfig:
    env = os.environ if environ is None else environ
    demo_raw = str(env.get("DASH_DEMO_DATA", "") or "").strip()
    static_raw = str(env.get("DASH_STATIC_DIR", "") or "").strip()
    return ServerConfig(
        bind_host=str(env.get("DASH_BIND", "127.0.0.1")).strip() or "127.0.0.1",
        bind_port=int(env.get("DASH_PORT", "1111")),
        iface=str(env.get("DASH_IFACE", "eth0")).strip() or "eth0",
        et_iface=str(env.get("DASH_ET_IFACE", "easytier0")).strip() or "easytier0",
        public_ip=str(env.get("DASH_PUBLIC_IP", "")).strip(),
        title=str(env.get("DASH_TITLE", "Kata Cloud Monitor")).strip() or "Kata Cloud Monitor",
        avatar=str(env.get("DASH_AVATAR", "CM")).strip() or "CM",
        badge=str(env.get("DASH_BADGE", "")).strip(),
        nft_table=str(env.get("DASH_NFT_TABLE", "cloud_traffic_acct")).strip() or "cloud_traffic_acct",
        price_per_gb=float(env.get("DASH_PRICE_PER_GB", "0.80")),
        bandwidth_limit_mbps=float(env.get("DASH_BANDWIDTH_MBPS", "30")),
        default_budget_cny=float(env.get("DASH_BUDGET_CNY", "20.0")),
        ledger_path=Path(env.get("DASH_LEDGER_PATH", "/var/lib/kata-cloud-monitor/service_ledger.json")),
        static_dir=Path(static_raw) if static_raw else DEFAULT_STATIC_DIR,
        easytier_cli=str(env.get("DASH_EASYTIER_CLI", "/usr/local/bin/easytier-cli")).strip(),
        demo_data_path=Path(demo_raw) if demo_raw else None,
    )


def parse_proc_net_dev(text: str) -> dict[str, tuple[int, int]]:
    out: dict[str, tuple[int, int]] = {}
    lines = text.splitlines()
    for line in lines[2:]:
        if ":" not in line:
            continue
        iface, rest = line.split(":", 1)
        parts = rest.split()
        if len(parts) >= 9:
            try:
                out[iface.strip()] = (int(parts[0]), int(parts[8]))  # (rx, tx)
            except ValueError:
                continue
    return out


def read_proc_net_dev(path: Path = Path("/proc/net/dev")) -> dict[str, tuple[int, int]]:
    try:
        return parse_proc_net_dev(path.read_text(encoding="utf-8"))
    except OSError:
        return {}


def read_system_metrics() -> dict[str, Any]:
    uptime_sec = 0.0
    try:
        uptime_sec = float(Path("/proc/uptime").read_text(encoding="utf-8").split()[0])
    except Exception:
        pass

    load = [0.0, 0.0, 0.0]
    try:
        parts = Path("/proc/loadavg").read_text(encoding="utf-8").split()[:3]
        load = [float(x) for x in parts]
    except Exception:
        pass

    mem_total = 0
    mem_avail = 0
    try:
        for line in Path("/proc/meminfo").read_text(encoding="utf-8").splitlines():
            if line.startswith("MemTotal:"):
                mem_total = int(line.split()[1]) * 1024
            elif line.startswith("MemAvailable:"):
                mem_avail = int(line.split()[1]) * 1024
    except Exception:
        pass
    mem_used = max(0, mem_total - mem_avail)
    mem_pct = round((mem_used / mem_total) * 100.0, 1) if mem_total > 0 else 0.0

    return {
        "hostname": socket.gethostname(),
        "uptime_sec": int(uptime_sec),
        "load": load,
        "mem_total": mem_total,
        "mem_used": mem_used,
        "mem_pct": mem_pct,
    }


def parse_vnstat_json(
    raw: dict[str, Any],
    iface: str,
    now_local: dt.datetime | None = None,
) -> dict[str, Any]:
    ifaces = raw.get("interfaces") or []
    entry = next((i for i in ifaces if i.get("name") == iface), ifaces[0] if ifaces else None)
    if not entry:
        return {"ok": False, "error": f"interface {iface} not in vnstat db"}

    traffic = entry.get("traffic") or {}
    now_dt = now_local or dt.datetime.now()
    today_key = (now_dt.year, now_dt.month, now_dt.day)
    month_key = (now_dt.year, now_dt.month)

    def fmt_ts(item: dict[str, Any], kind: str) -> str:
        d = item.get("date") or {}
        t = item.get("time") or {}
        y, m, day = d.get("year", 0), d.get("month", 0), d.get("day", 0)
        h, mn = t.get("hour", 0), t.get("minute", 0)
        if kind == "fiveminute":
            return f"{h:02d}:{mn:02d}"
        if kind == "hour":
            return f"{m:02d}-{day:02d} {h:02d}:00"
        if kind == "day":
            return f"{m:02d}-{day:02d}"
        if kind == "month":
            return f"{y:04d}-{m:02d}"
        return ""

    def fmt_key(item: dict[str, Any], kind: str) -> str:
        d = item.get("date") or {}
        t = item.get("time") or {}
        y, m, day = int(d.get("year", 0) or 0), int(d.get("month", 0) or 0), int(d.get("day", 0) or 0)
        h, mn = int(t.get("hour", 0) or 0), int(t.get("minute", 0) or 0)
        if kind == "fiveminute":
            return f"{y:04d}-{m:02d}-{day:02d} {h:02d}:{mn:02d}"
        if kind == "hour":
            return f"{y:04d}-{m:02d}-{day:02d} {h:02d}"
        if kind == "day":
            return f"{y:04d}-{m:02d}-{day:02d}"
        if kind == "month":
            return f"{y:04d}-{m:02d}"
        return ""

    def norm_list(items: list[dict[str, Any]], kind: str, limit: int) -> list[dict[str, Any]]:
        ordered = sorted(items, key=lambda x: x.get("timestamp", 0))[-limit:]
        return [
            {
                "key": fmt_key(it, kind),
                "label": fmt_ts(it, kind),
                "ts": int(it.get("timestamp", 0)),
                "rx": int(it.get("rx", 0)),
                "tx": int(it.get("tx", 0)),
            }
            for it in ordered
        ]

    today_rx, today_tx = 0, 0
    for it in traffic.get("day") or []:
        d = it.get("date") or {}
        if (d.get("year"), d.get("month"), d.get("day")) == today_key:
            today_rx = int(it.get("rx", 0))
            today_tx = int(it.get("tx", 0))
            break

    month_rx, month_tx = 0, 0
    for it in traffic.get("month") or []:
        d = it.get("date") or {}
        if (d.get("year"), d.get("month")) == month_key:
            month_rx = int(it.get("rx", 0))
            month_tx = int(it.get("tx", 0))
            break

    tot = traffic.get("total") or {}
    created = entry.get("created") or {}
    updated = entry.get("updated") or {}

    day_all_ordered = sorted(traffic.get("day") or [], key=lambda x: x.get("timestamp", 0))[-400:]
    day_all = []
    for it in day_all_ordered:
        d = it.get("date") or {}
        y, m, day_n = int(d.get("year", 0) or 0), int(d.get("month", 0) or 0), int(d.get("day", 0) or 0)
        if y > 0 and m > 0 and day_n > 0:
            day_all.append(
                {
                    "date": f"{y:04d}-{m:02d}-{day_n:02d}",
                    "ts": int(it.get("timestamp", 0)),
                    "rx": int(it.get("rx", 0)),
                    "tx": int(it.get("tx", 0)),
                }
            )

    return {
        "ok": True,
        "created_ts": int(created.get("timestamp", 0)),
        "updated_ts": int(updated.get("timestamp", 0)),
        "today": {"rx": today_rx, "tx": today_tx},
        "month": {"rx": month_rx, "tx": month_tx},
        "total": {"rx": int(tot.get("rx", 0)), "tx": int(tot.get("tx", 0))},
        "fiveminute": norm_list(traffic.get("fiveminute") or [], "fiveminute", 36),
        "hour": norm_list(traffic.get("hour") or [], "hour", 24),
        "day": norm_list(traffic.get("day") or [], "day", 30),
        "day_all": day_all,
        "month_list": norm_list(traffic.get("month") or [], "month", 12),
    }


def fetch_vnstat(iface: str) -> dict[str, Any]:
    try:
        proc = subprocess.run(
            ["vnstat", "-i", iface, "--json"],
            capture_output=True,
            text=True,
            timeout=5,
            check=True,
        )
        raw = json.loads(proc.stdout)
    except Exception as exc:
        return {"ok": False, "error": str(exc)}
    return parse_vnstat_json(raw, iface)


def fetch_service_states() -> dict[str, str]:
    states: dict[str, str] = {}
    for sid, _, _, _, is_unit in BILLABLE_SERVICE_META:
        if not is_unit:
            states[sid] = "system"
            continue
        try:
            proc = subprocess.run(
                ["systemctl", "is-active", sid],
                capture_output=True,
                text=True,
                timeout=2,
            )
            states[sid] = proc.stdout.strip() or "unknown"
        except Exception:
            states[sid] = "unknown"
    return states


def normalize_service_ledger(
    raw: dict[str, Any] | None,
    states: Mapping[str, str] | None = None,
    now_local: dt.datetime | None = None,
) -> dict[str, Any]:
    state_map = dict(states or {})
    meta = [
        {
            "id": sid,
            "label": label,
            "desc": desc,
            "color": color,
            "active": state_map.get(sid, "system" if not is_unit else "unknown"),
        }
        for sid, label, desc, color, is_unit in BILLABLE_SERVICE_META
    ]
    if not isinstance(raw, dict):
        return {"ok": False, "meta": meta}

    now_dt = now_local or dt.datetime.now()
    day_key = now_dt.strftime("%Y-%m-%d")
    month_key = now_dt.strftime("%Y-%m")

    def norm_bucket(b: dict[str, Any] | None) -> dict[str, dict[str, int]]:
        res: dict[str, dict[str, int]] = {}
        keys = [m["id"] for m in meta] + ["vpc-internal"]
        for k in keys:
            item = (b or {}).get(k) or {}
            res[k] = {"tx": int(item.get("tx", 0) or 0), "rx": int(item.get("rx", 0) or 0)}
        return res

    raw_fm = raw.get("fiveminutes") or {}
    norm_fm: dict[str, dict[str, dict[str, int]]] = {}
    for k in sorted(raw_fm.keys())[-48:]:
        if isinstance(k, str) and len(k) == 16:
            norm_fm[k] = norm_bucket(raw_fm.get(k))

    raw_hours = raw.get("hours") or {}
    norm_hours: dict[str, dict[str, dict[str, int]]] = {}
    for k in sorted(raw_hours.keys())[-48:]:
        if isinstance(k, str) and len(k) == 13:
            norm_hours[k] = norm_bucket(raw_hours.get(k))

    raw_days = raw.get("days") or {}
    norm_days: dict[str, dict[str, dict[str, int]]] = {}
    for dk in sorted(raw_days.keys()):
        if isinstance(dk, str) and len(dk) == 10:
            norm_days[dk] = norm_bucket(raw_days.get(dk))

    raw_months = raw.get("months") or {}
    norm_months: dict[str, dict[str, dict[str, int]]] = {}
    for mk in sorted(raw_months.keys()):
        if isinstance(mk, str) and len(mk) == 7:
            norm_months[mk] = norm_bucket(raw_months.get(mk))

    return {
        "ok": True,
        "created_ts": int(raw.get("created_ts", 0) or 0),
        "updated_ts": int(raw.get("updated_ts", 0) or 0),
        "day_key": day_key,
        "month_key": month_key,
        "today": norm_bucket(raw_days.get(day_key)),
        "month": norm_bucket(raw_months.get(month_key)),
        "total": norm_bucket(raw.get("total")),
        "fiveminutes": norm_fm,
        "hours": norm_hours,
        "days": norm_days,
        "months": norm_months,
        "hour_activity": raw.get("hour_activity") or {},
        "meta": meta,
    }


def fetch_service_ledger(ledger_path: Path) -> dict[str, Any]:
    states = fetch_service_states()
    if not ledger_path.is_file():
        return normalize_service_ledger(None, states)
    try:
        raw = json.loads(ledger_path.read_text(encoding="utf-8"))
    except Exception as exc:
        base = normalize_service_ledger(None, states)
        base["error"] = str(exc)
        return base
    return normalize_service_ledger(raw, states)


def fetch_easytier_peers(cli_path: str) -> list[dict[str, Any]]:
    if not cli_path:
        return []
    try:
        proc = subprocess.run(
            [cli_path, "-o", "json", "peer"],
            capture_output=True,
            text=True,
            timeout=4,
            check=True,
        )
        data = json.loads(proc.stdout)
        if isinstance(data, list):
            return [
                {
                    "hostname": str(p.get("hostname", "")),
                    "ipv4": str(p.get("ipv4", "")),
                    "cost": str(p.get("cost", "")),
                    "lat_ms": str(p.get("lat_ms", "-")),
                    "loss_rate": str(p.get("loss_rate", "-")),
                    "rx_bytes": str(p.get("rx_bytes", "-")),
                    "tx_bytes": str(p.get("tx_bytes", "-")),
                    "tunnel_proto": str(p.get("tunnel_proto", "-")),
                    "nat_type": str(p.get("nat_type", "-")),
                }
                for p in data
            ]
    except Exception:
        pass
    return []


class MetricsCollector:
    def __init__(self, config: ServerConfig | None = None) -> None:
        self.config = config or load_config()
        self._lock = threading.Lock()
        self._series: collections.deque[dict[str, Any]] = collections.deque(maxlen=RING_MAX)
        self._prev_mono: float | None = None
        self._prev_rx = 0
        self._prev_tx = 0
        self._cur_rx_bps = 0.0
        self._cur_tx_bps = 0.0
        self._boot_rx = 0
        self._boot_tx = 0
        self._et_rx = 0
        self._et_tx = 0
        self._slow_ts = 0.0
        self._vnstat: dict[str, Any] = {"ok": False}
        self._service_ledger: dict[str, Any] = {"ok": False, "meta": []}
        self._peers: list[dict[str, Any]] = []
        self._system: dict[str, Any] = {}
        self._demo_snapshot: dict[str, Any] | None = None
        self._stop = threading.Event()

        if self.config.demo_data_path and self.config.demo_data_path.is_file():
            self._load_demo_snapshot()
        else:
            self._sample_once()
            self._refresh_slow()

    def _load_demo_snapshot(self) -> None:
        assert self.config.demo_data_path is not None
        raw = json.loads(self.config.demo_data_path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            with self._lock:
                self._demo_snapshot = raw

    def _sample_once(self) -> None:
        devs = read_proc_net_dev()
        now_mono = time.monotonic()
        now_wall = int(time.time())
        rx, tx = devs.get(self.config.iface, (0, 0))
        et_rx, et_tx = devs.get(self.config.et_iface, (0, 0))

        rx_bps = 0.0
        tx_bps = 0.0
        if self._prev_mono is not None:
            dt_s = max(0.2, now_mono - self._prev_mono)
            d_rx = max(0, rx - self._prev_rx)
            d_tx = max(0, tx - self._prev_tx)
            rx_bps = (d_rx * 8.0) / dt_s
            tx_bps = (d_tx * 8.0) / dt_s

        self._prev_mono = now_mono
        self._prev_rx = rx
        self._prev_tx = tx

        with self._lock:
            self._boot_rx = rx
            self._boot_tx = tx
            self._et_rx = et_rx
            self._et_tx = et_tx
            self._cur_rx_bps = rx_bps
            self._cur_tx_bps = tx_bps
            self._series.append(
                {
                    "t": now_wall,
                    "rx_bps": round(rx_bps, 1),
                    "tx_bps": round(tx_bps, 1),
                }
            )

    def _refresh_slow(self) -> None:
        vn = fetch_vnstat(self.config.iface)
        ledger = fetch_service_ledger(self.config.ledger_path)
        peers = fetch_easytier_peers(self.config.easytier_cli)
        sysm = read_system_metrics()
        with self._lock:
            self._vnstat = vn
            self._service_ledger = ledger
            self._peers = peers
            self._system = sysm
            self._slow_ts = time.monotonic()

    def run_loop(self) -> None:
        if self._demo_snapshot is not None:
            while not self._stop.is_set():
                self._stop.wait(SAMPLE_INTERVAL)
            return
        while not self._stop.is_set():
            self._sample_once()
            if time.monotonic() - self._slow_ts >= SLOW_CACHE_TTL:
                self._refresh_slow()
            self._stop.wait(SAMPLE_INTERVAL)

    def stop(self) -> None:
        self._stop.set()

    def snapshot(self) -> dict[str, Any]:
        with self._lock:
            if self._demo_snapshot is not None:
                snap = dict(self._demo_snapshot)
                snap.setdefault("now_ts", int(time.time()))
                snap.setdefault("now_str", dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"))
                snap.setdefault("title", self.config.title)
                snap.setdefault("avatar", self.config.avatar)
                snap.setdefault("badge", self.config.badge)
                snap.setdefault("nft_table", self.config.nft_table)
                snap.setdefault("public_ip", self.config.public_ip)
                snap.setdefault("intranet_ip", self.config.bind_host)
                snap.setdefault("bind_port", self.config.bind_port)
                snap.setdefault("iface", self.config.iface)
                snap.setdefault("et_iface", self.config.et_iface)
                snap.setdefault("bandwidth_limit_mbps", self.config.bandwidth_limit_mbps)
                snap.setdefault("default_price_per_gb", self.config.price_per_gb)
                snap.setdefault("default_budget_cny", self.config.default_budget_cny)
                return snap

            return {
                "now_ts": int(time.time()),
                "now_str": dt.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "title": self.config.title,
                "avatar": self.config.avatar,
                "badge": self.config.badge,
                "nft_table": self.config.nft_table,
                "public_ip": self.config.public_ip,
                "intranet_ip": self.config.bind_host,
                "bind_port": self.config.bind_port,
                "iface": self.config.iface,
                "et_iface": self.config.et_iface,
                "bandwidth_limit_mbps": self.config.bandwidth_limit_mbps,
                "default_price_per_gb": self.config.price_per_gb,
                "default_budget_cny": self.config.default_budget_cny,
                "system": dict(self._system),
                "live": {
                    "rx_bps": round(self._cur_rx_bps, 1),
                    "tx_bps": round(self._cur_tx_bps, 1),
                    "boot_rx_bytes": self._boot_rx,
                    "boot_tx_bytes": self._boot_tx,
                    "et_rx_bytes": self._et_rx,
                    "et_tx_bytes": self._et_tx,
                    "series": list(self._series),
                },
                "vnstat": self._vnstat,
                "service_ledger": self._service_ledger,
                "peers": list(self._peers),
            }


class FreeBindHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = True

    def server_bind(self) -> None:
        try:
            self.socket.setsockopt(socket.IPPROTO_IP, 15, 1)  # IP_FREEBIND
        except OSError:
            pass
        super().server_bind()


def resolve_static_asset(static_dir: Path, raw_path: str) -> Path | None:
    clean_path = unquote(raw_path.split("?", 1)[0])
    if clean_path in ("", "/"):
        rel = "index.html"
    else:
        rel = clean_path.lstrip("/")
    if not rel or "\x00" in rel:
        return None
    root = static_dir.resolve()
    try:
        candidate = (root / rel).resolve()
    except OSError:
        return None
    if candidate != root and root not in candidate.parents:
        return None
    if not candidate.is_file():
        return None
    return candidate


def make_handler(collector: MetricsCollector, static_dir: Path | None = None):
    asset_root = (static_dir or collector.config.static_dir).resolve()

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt: str, *args: Any) -> None:
            return

        def _send(self, code: int, ctype: str, body: bytes) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            self.wfile.write(body)

        def do_GET(self) -> None:
            path = self.path.split("?", 1)[0]
            if path == "/api/stats":
                payload = json.dumps(collector.snapshot(), ensure_ascii=False).encode("utf-8")
                self._send(HTTPStatus.OK, "application/json; charset=utf-8", payload)
                return
            if path == "/healthz":
                self._send(HTTPStatus.OK, "text/plain; charset=utf-8", b"ok\n")
                return

            asset = resolve_static_asset(asset_root, self.path)
            if asset is not None:
                ctype = CONTENT_TYPES.get(asset.suffix.lower()) or mimetypes.guess_type(str(asset))[0] or "application/octet-stream"
                try:
                    body = asset.read_bytes()
                except OSError:
                    self._send(HTTPStatus.INTERNAL_SERVER_ERROR, "text/plain; charset=utf-8", b"read error\n")
                    return
                self._send(HTTPStatus.OK, ctype, body)
                return

            self._send(HTTPStatus.NOT_FOUND, "text/plain; charset=utf-8", b"not found\n")

    return Handler


def main() -> int:
    config = load_config()
    collector = MetricsCollector(config)
    t = threading.Thread(target=collector.run_loop, daemon=True)
    t.start()

    server = FreeBindHTTPServer((config.bind_host, config.bind_port), make_handler(collector, config.static_dir))

    def _shutdown(_sig: int, _frame: Any) -> None:
        collector.stop()
        threading.Thread(target=server.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _shutdown)
    signal.signal(signal.SIGINT, _shutdown)
    print(f"kata-cloud-monitor listening on http://{config.bind_host}:{config.bind_port} (iface={config.iface})", flush=True)
    try:
        server.serve_forever(poll_interval=0.5)
    finally:
        collector.stop()
        server.server_close()
    return 0


if __name__ == "__main__":
    sys.exit(main())
