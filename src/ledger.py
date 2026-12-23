#!/usr/bin/env python3
"""
Persistent per-service eth0 traffic ledger collector for Kata Cloud Monitor.

Reads kernel nftables counters from `table inet <table_name>`, computes
monotonic deltas, and persists 5-minute/hourly/daily/monthly/total TX & RX bytes
atomically to JSON (mode 0644) alongside optional hourly Xray/RustDesk activity.
"""

from __future__ import annotations

import datetime as dt
import json
import os
import re
import subprocess
import sys
import tempfile
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Iterable, Mapping

SERVICES = ("rustdesk-hbbr", "rustdesk-hbbs", "easytier", "xray-intranet", "ssh", "other", "vpc-internal")
KEEP_FIVEMIN = 72   # 6 hours @ 5m
KEEP_HOURS = 168    # 7 days @ 1h
KEEP_DAYS = 400
KEEP_MONTHS = 24
ACTIVITY_REFRESH_SEC = 60

XRAY_ACCEPT_RE = re.compile(
    r"(\d{4})/(\d{2})/(\d{2})\s+(\d{2}):\d{2}:\d{2}\.\d+\s+from\s+([\d.]+):\d+\s+accepted\s+(?:tcp|udp):([^\s]+)\s+\[.*?->\s+([^\]]+)\]"
)
HBBR_PAIR_RE = re.compile(
    r"\[(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\.\d+[^\]]*\].*Relayrequest\s+\S+\s+from\s+\[(?:::ffff:)?([\d.]+)\]:(\d+)\s+got paired"
)
HBBR_CLOSE_RE = re.compile(
    r"\[(\d{4}-\d{2}-\d{2}\s+\d{2}:\d{2}:\d{2})\.\d+[^\]]*\].*Relay of\s+\[(?:::ffff:)?([\d.]+)\]:(\d+)\s+closed"
)


@dataclass(frozen=True)
class LedgerConfig:
    ledger_path: Path = Path("/var/lib/kata-cloud-monitor/service_ledger.json")
    nft_table: str = "cloud_traffic_acct"
    nft_acct_path: Path = Path("/etc/nftables.d/cloud-traffic-acct.nft")
    easytier_cgroup: Path = Path("/sys/fs/cgroup/system.slice/easytier.service")
    host_aliases_path: Path | None = None
    host_aliases_inline: str = ""
    xray_unit: str = "xray-intranet"
    hbbr_unit: str = "rustdesk-hbbr"


def load_ledger_config(environ: Mapping[str, str] | None = None) -> LedgerConfig:
    env = os.environ if environ is None else environ
    aliases_path_raw = str(env.get("LEDGER_HOST_ALIASES_PATH", "") or "").strip()
    return LedgerConfig(
        ledger_path=Path(env.get("LEDGER_PATH", "/var/lib/kata-cloud-monitor/service_ledger.json")),
        nft_table=str(env.get("LEDGER_NFT_TABLE", "cloud_traffic_acct")).strip() or "cloud_traffic_acct",
        nft_acct_path=Path(env.get("LEDGER_NFT_ACCT_PATH", "/etc/nftables.d/cloud-traffic-acct.nft")),
        easytier_cgroup=Path(env.get("LEDGER_EASYTIER_CGROUP", "/sys/fs/cgroup/system.slice/easytier.service")),
        host_aliases_path=Path(aliases_path_raw) if aliases_path_raw else None,
        host_aliases_inline=str(env.get("LEDGER_HOST_ALIASES", "") or "").strip(),
        xray_unit=str(env.get("LEDGER_XRAY_UNIT", "xray-intranet")).strip() or "xray-intranet",
        hbbr_unit=str(env.get("LEDGER_HBBR_UNIT", "rustdesk-hbbr")).strip() or "rustdesk-hbbr",
    )


def load_host_aliases(config: LedgerConfig) -> dict[str, str]:
    aliases: dict[str, str] = {}
    if config.host_aliases_path and config.host_aliases_path.is_file():
        try:
            parsed = json.loads(config.host_aliases_path.read_text(encoding="utf-8"))
            if isinstance(parsed, dict):
                for k, v in parsed.items():
                    ks, vs = str(k).strip(), str(v).strip()
                    if ks and vs:
                        aliases[ks] = vs
        except Exception:
            pass

    inline = config.host_aliases_inline
    if inline:
        if inline.startswith("{"):
            try:
                parsed = json.loads(inline)
                if isinstance(parsed, dict):
                    for k, v in parsed.items():
                        ks, vs = str(k).strip(), str(v).strip()
                        if ks and vs:
                            aliases[ks] = vs
            except Exception:
                pass
        else:
            for item in inline.split(","):
                if "=" not in item:
                    continue
                k, v = item.split("=", 1)
                ks, vs = k.strip(), v.strip()
                if ks and vs:
                    aliases[ks] = vs
    return aliases


def empty_bucket() -> dict[str, dict[str, int]]:
    return {s: {"tx": 0, "rx": 0} for s in SERVICES}


def ensure_bucket(b: dict[str, Any] | None) -> dict[str, dict[str, int]]:
    res = empty_bucket()
    if isinstance(b, dict):
        for s in SERVICES:
            item = b.get(s)
            if isinstance(item, dict):
                res[s]["tx"] = int(item.get("tx", 0) or 0)
                res[s]["rx"] = int(item.get("rx", 0) or 0)
    return res


def parse_nft_json(doc: Mapping[str, Any]) -> dict[str, dict[str, int]]:
    totals = empty_bucket()
    for obj in doc.get("nftables") or []:
        rule = obj.get("rule") if isinstance(obj, Mapping) else None
        if not isinstance(rule, Mapping):
            continue
        comment = str(rule.get("comment") or "")
        if not comment.startswith("svc:"):
            continue
        parts = comment.split(":")
        if len(parts) != 3:
            continue
        _, svc, direction = parts
        if svc not in totals or direction not in ("tx", "rx"):
            continue
        for expr in rule.get("expr") or []:
            if isinstance(expr, Mapping) and "counter" in expr:
                c = expr["counter"]
                if isinstance(c, Mapping):
                    totals[svc][direction] += int(c.get("bytes", 0) or 0)
    return totals


def read_nft_counters(table_name: str) -> dict[str, dict[str, int]]:
    proc = subprocess.run(
        ["/usr/sbin/nft", "-j", "list", "table", "inet", table_name],
        capture_output=True,
        text=True,
        timeout=5,
        check=True,
    )
    doc = json.loads(proc.stdout)
    return parse_nft_json(doc)


def get_easytier_ino(cgroup_path: Path) -> int:
    try:
        return int(cgroup_path.stat().st_ino)
    except OSError:
        return 0


def atomic_write_json(path: Path, data: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp_name = tempfile.mkstemp(prefix=".ledger.", dir=str(path.parent))
    tmp = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, separators=(",", ":"))
            fh.flush()
            os.fsync(fh.fileno())
        os.chmod(tmp, 0o644)
        os.replace(tmp, path)
    except Exception:
        try:
            tmp.unlink(missing_ok=True)
        except OSError:
            pass
        raise


def format_target(dst: str, host_aliases: Mapping[str, str] | None = None) -> str:
    if ":" not in dst:
        return dst
    host, port = dst.rsplit(":", 1)
    alias_map = host_aliases or {}
    return f"{alias_map.get(host, host)}:{port}"


def parse_activity_lines(
    xray_lines: Iterable[str],
    hbbr_lines: Iterable[str],
    host_aliases: Mapping[str, str] | None = None,
    now_dt: dt.datetime | None = None,
) -> dict[str, dict[str, Any]]:
    activity: dict[str, dict[str, Any]] = {}

    def get_slot(hk: str) -> dict[str, Any]:
        return activity.setdefault(hk, {"xray_ports": {}, "hbbr_sessions": 0, "hbbr_sec": 0})

    for line in xray_lines:
        m = XRAY_ACCEPT_RE.search(line)
        if not m:
            continue
        y, mo, d, hh, _src, dst, out = m.groups()
        if out.strip() == "blocked":
            continue
        hk = f"{y}-{mo}-{d} {hh}"
        tgt = format_target(dst, host_aliases)
        ports = get_slot(hk)["xray_ports"]
        ports[tgt] = int(ports.get(tgt, 0)) + 1

    open_sessions: dict[str, dt.datetime] = {}
    ref_now = now_dt or dt.datetime.now()

    def credit_span(start_dt: dt.datetime, end_dt: dt.datetime) -> None:
        if end_dt < start_dt:
            end_dt = start_dt
        cur = start_dt
        while cur <= end_dt:
            hk = cur.strftime("%Y-%m-%d %H")
            nxt = cur.replace(minute=0, second=0, microsecond=0) + dt.timedelta(hours=1)
            seg_end = min(end_dt, nxt)
            sec = max(1, int((seg_end - cur).total_seconds()))
            slot = get_slot(hk)
            slot["hbbr_sec"] = int(slot.get("hbbr_sec", 0)) + sec
            if cur == start_dt or (cur.minute == 0 and cur.second == 0):
                slot["hbbr_sessions"] = int(slot.get("hbbr_sessions", 0)) + 1
            if seg_end >= end_dt:
                break
            cur = nxt

    for line in hbbr_lines:
        mp = HBBR_PAIR_RE.search(line)
        if mp:
            ts_s, ip, port = mp.groups()
            try:
                t_dt = dt.datetime.strptime(ts_s, "%Y-%m-%d %H:%M:%S")
            except ValueError:
                continue
            open_sessions[f"{ip}:{port}"] = t_dt
            continue
        mc = HBBR_CLOSE_RE.search(line)
        if mc:
            ts_s, ip, port = mc.groups()
            try:
                t_dt = dt.datetime.strptime(ts_s, "%Y-%m-%d %H:%M:%S")
            except ValueError:
                continue
            ep = f"{ip}:{port}"
            st = open_sessions.pop(ep, None)
            if st is not None:
                credit_span(st, t_dt)

    for st in open_sessions.values():
        if (ref_now - st).total_seconds() <= 6 * 3600:
            credit_span(st, ref_now)

    cleaned: dict[str, dict[str, Any]] = {}
    for hk in sorted(activity.keys())[-72:]:
        sl = activity[hk]
        top_ports = dict(sorted(sl["xray_ports"].items(), key=lambda kv: (-kv[1], kv[0]))[:8])
        if top_ports or sl["hbbr_sessions"] > 0 or sl["hbbr_sec"] > 0:
            cleaned[hk] = {
                "xray_ports": top_ports,
                "hbbr_sessions": int(sl["hbbr_sessions"]),
                "hbbr_sec": int(sl["hbbr_sec"]),
            }
    return cleaned


def collect_hour_activity(config: LedgerConfig, host_aliases: Mapping[str, str]) -> dict[str, dict[str, Any]]:
    xray_lines: list[str] = []
    hbbr_lines: list[str] = []
    try:
        proc = subprocess.run(
            ["journalctl", "-u", config.xray_unit, "--since", "48 hours ago", "--no-pager", "-o", "cat"],
            capture_output=True,
            text=True,
            timeout=4,
        )
        xray_lines = proc.stdout.splitlines()
    except Exception:
        pass
    try:
        proc = subprocess.run(
            ["journalctl", "-u", config.hbbr_unit, "--since", "48 hours ago", "--no-pager", "-o", "cat"],
            capture_output=True,
            text=True,
            timeout=4,
        )
        hbbr_lines = proc.stdout.splitlines()
    except Exception:
        pass
    return parse_activity_lines(xray_lines, hbbr_lines, host_aliases)


def load_ledger(ledger_path: Path, easytier_ino: int = 0) -> dict[str, Any]:
    now_ts = int(time.time())
    if ledger_path.is_file():
        try:
            data = json.loads(ledger_path.read_text(encoding="utf-8"))
            if isinstance(data, dict) and data.get("version") == 1:
                return data
        except Exception:
            pass
    return {
        "version": 1,
        "created_ts": now_ts,
        "updated_ts": now_ts,
        "easytier_cgroup_ino": easytier_ino,
        "last_nft_raw": empty_bucket(),
        "fiveminutes": {},
        "hours": {},
        "days": {},
        "months": {},
        "total": empty_bucket(),
        "hour_activity": {},
        "activity_updated_ts": 0,
    }


def apply_counter_deltas(
    ledger: dict[str, Any],
    curr: Mapping[str, Mapping[str, int]],
    now_local: dt.datetime,
) -> bool:
    fm_min = (now_local.minute // 5) * 5
    fm_key = now_local.strftime(f"%Y-%m-%d %H:{fm_min:02d}")
    hour_key = now_local.strftime("%Y-%m-%d %H")
    day_key = now_local.strftime("%Y-%m-%d")
    month_key = now_local.strftime("%Y-%m")

    prev = ensure_bucket(ledger.get("last_nft_raw"))
    fiveminutes = ledger.setdefault("fiveminutes", {})
    hours = ledger.setdefault("hours", {})
    days = ledger.setdefault("days", {})
    months = ledger.setdefault("months", {})
    fm_bucket = ensure_bucket(fiveminutes.get(fm_key))
    hour_bucket = ensure_bucket(hours.get(hour_key))
    day_bucket = ensure_bucket(days.get(day_key))
    month_bucket = ensure_bucket(months.get(month_key))
    total_bucket = ensure_bucket(ledger.get("total"))

    any_delta = False
    for svc in SERVICES:
        for d in ("tx", "rx"):
            c_val = int((curr.get(svc) or {}).get(d, 0) or 0)
            p_val = prev[svc][d]
            delta = (c_val - p_val) if c_val >= p_val else c_val
            if delta > 0:
                any_delta = True
                fm_bucket[svc][d] += delta
                hour_bucket[svc][d] += delta
                day_bucket[svc][d] += delta
                month_bucket[svc][d] += delta
                total_bucket[svc][d] += delta

    fiveminutes[fm_key] = fm_bucket
    hours[hour_key] = hour_bucket
    days[day_key] = day_bucket
    months[month_key] = month_bucket
    ledger["total"] = total_bucket
    ledger["last_nft_raw"] = ensure_bucket(dict(curr))

    if len(fiveminutes) > KEEP_FIVEMIN:
        for k in sorted(fiveminutes.keys())[:-KEEP_FIVEMIN]:
            fiveminutes.pop(k, None)
    if len(hours) > KEEP_HOURS:
        for k in sorted(hours.keys())[:-KEEP_HOURS]:
            hours.pop(k, None)
    if len(days) > KEEP_DAYS:
        for k in sorted(days.keys())[:-KEEP_DAYS]:
            days.pop(k, None)
    if len(months) > KEEP_MONTHS:
        for k in sorted(months.keys())[:-KEEP_MONTHS]:
            months.pop(k, None)

    return any_delta


def main() -> int:
    config = load_ledger_config()
    host_aliases = load_host_aliases(config)
    now_local = dt.datetime.now()
    now_ts = int(time.time())
    cur_ino = get_easytier_ino(config.easytier_cgroup)

    ledger = load_ledger(config.ledger_path, easytier_ino=cur_ino)
    try:
        curr = read_nft_counters(config.nft_table)
    except subprocess.CalledProcessError:
        if config.nft_acct_path.is_file():
            subprocess.run(["/usr/sbin/nft", "-f", str(config.nft_acct_path)], check=True, timeout=5)
            curr = read_nft_counters(config.nft_table)
        else:
            return 1

    any_delta = apply_counter_deltas(ledger, curr, now_local)

    act_upd = int(ledger.get("activity_updated_ts", 0) or 0)
    act_refreshed = False
    if not ledger.get("hour_activity") or (now_ts - act_upd >= ACTIVITY_REFRESH_SEC):
        ledger["hour_activity"] = collect_hour_activity(config, host_aliases)
        ledger["activity_updated_ts"] = now_ts
        act_refreshed = True

    old_ino = int(ledger.get("easytier_cgroup_ino", 0) or 0)
    reloaded = False
    if cur_ino > 0 and old_ino > 0 and cur_ino != old_ino and config.nft_acct_path.is_file():
        subprocess.run(["/usr/sbin/nft", "-f", str(config.nft_acct_path)], check=True, timeout=5)
        ledger["last_nft_raw"] = empty_bucket()
        ledger["easytier_cgroup_ino"] = cur_ino
        reloaded = True
    elif cur_ino > 0 and old_ino == 0:
        ledger["easytier_cgroup_ino"] = cur_ino

    last_upd = int(ledger.get("updated_ts", 0) or 0)
    if any_delta or reloaded or act_refreshed or not config.ledger_path.is_file() or (now_ts - last_upd >= 60):
        ledger["updated_ts"] = now_ts
        atomic_write_json(config.ledger_path, ledger)
    return 0


if __name__ == "__main__":
    sys.exit(main())
