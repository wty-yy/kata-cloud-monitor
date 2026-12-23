#!/usr/bin/env python3
"""Quick terminal summary CLI for Kata Cloud Monitor."""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.request
from typing import Any, Mapping

GB = 1024 ** 3


def fmt_b(n: float) -> str:
    n = float(n or 0)
    for unit in ("B", "KB", "MB", "GB", "TB"):
        if n < 1024 or unit == "TB":
            return f"{n:.2f} {unit}" if unit != "B" else f"{int(n)} B"
        n /= 1024
    return f"{n:.2f} TB"


def fmt_bps(b: float) -> str:
    b = float(b or 0)
    if b < 1000:
        return f"{b:.0f} bps"
    if b < 1e6:
        return f"{b / 1e3:.1f} Kbps"
    return f"{b / 1e6:.2f} Mbps"


def fmt_cny(b: float, price: float) -> str:
    v = (float(b or 0) / GB) * price
    if b <= 0:
        return "CNY 0.00"
    return f"CNY {v:.4f}" if v < 0.01 else f"CNY {v:.2f}"


def resolve_base_url(cli_url: str | None = None, environ: Mapping[str, str] | None = None) -> str:
    env = os.environ if environ is None else environ
    raw = (
        cli_url
        or env.get("DASH_URL")
        or env.get("KATA_CLOUD_MONITOR_URL")
        or "http://127.0.0.1:1111"
    )
    return str(raw).strip().rstrip("/")


def render_summary(data: Mapping[str, Any], base_url: str) -> str:
    price = float(data.get("default_price_per_gb", 0.80))
    live = data.get("live") or {}
    sysm = data.get("system") or {}
    sl = data.get("service_ledger") or {}
    title = str(data.get("title") or "Kata Cloud Monitor")
    public_ip = str(data.get("public_ip") or "").strip()
    header_meta = f"{public_ip} / {data.get('now_str', '-')}" if public_ip else str(data.get("now_str", "-"))

    lines = [
        f"=== {title} ({header_meta}) ===",
        f"Web UI     : {base_url}",
        f"Live Rate  : TX {fmt_bps(live.get('tx_bps', 0))} | RX {fmt_bps(live.get('rx_bps', 0))}",
        f"System     : Mem {sysm.get('mem_pct', 0)}% | Load {sysm.get('load')}",
    ]

    if sl.get("ok"):
        meta = sl.get("meta") or []
        for rng, label in (("today", f"Today ({sl.get('day_key')})"), ("month", f"Month ({sl.get('month_key')})")):
            bucket = sl.get(rng) or {}
            pub_tx = sum(int((bucket.get(m["id"]) or {}).get("tx", 0)) for m in meta)
            vpc_tx = int((bucket.get("vpc-internal") or {}).get("tx", 0))
            lines.append(
                f"--- {label} Billable Public TX: {fmt_b(pub_tx)} ({fmt_cny(pub_tx, price)}) | VPC Free Excluded: {fmt_b(vpc_tx)} ---"
            )
            for m in meta:
                rec = bucket.get(m["id"]) or {}
                tx, rx = int(rec.get("tx", 0)), int(rec.get("rx", 0))
                pct = (tx / pub_tx * 100.0) if pub_tx > 0 else 0.0
                lines.append(
                    f"  {m['id']:15s} [{m['active']:6s}] TX {fmt_b(tx):>10s} ({pct:5.1f}%) {fmt_cny(tx, price):>10s} | RX {fmt_b(rx):>10s}"
                )
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Show Kata Cloud Monitor public egress and cost summary.")
    parser.add_argument("--url", default=None, help="Base URL of dashboard server (default: $DASH_URL or http://127.0.0.1:1111)")
    parser.add_argument("--timeout", type=float, default=3.0, help="HTTP timeout in seconds")
    args = parser.parse_args(argv)

    base_url = resolve_base_url(args.url)
    stats_url = f"{base_url}/api/stats"
    try:
        with urllib.request.urlopen(stats_url, timeout=args.timeout) as resp:
            data = json.loads(resp.read().decode("utf-8"))
    except Exception as exc:
        print(f"Dashboard unreachable ({stats_url}): {exc}", file=sys.stderr)
        return 1

    print(render_summary(data, base_url))
    return 0


if __name__ == "__main__":
    sys.exit(main())
