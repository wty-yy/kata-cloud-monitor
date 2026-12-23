"""Unit tests for src/server.py."""

from __future__ import annotations

import datetime as dt
import json
import tempfile
import threading
import unittest
import urllib.error
import urllib.request
from pathlib import Path

from src.server import (
    DEFAULT_STATIC_DIR,
    FreeBindHTTPServer,
    MetricsCollector,
    ServerConfig,
    load_config,
    make_handler,
    normalize_service_ledger,
    parse_proc_net_dev,
    parse_vnstat_json,
    resolve_static_asset,
)


class ServerParsingTests(unittest.TestCase):
    def test_load_config_defaults_are_sanitized(self) -> None:
        cfg = load_config({})
        self.assertEqual(cfg.bind_host, "127.0.0.1")
        self.assertEqual(cfg.bind_port, 1111)
        self.assertEqual(cfg.title, "Kata Cloud Monitor")
        self.assertEqual(cfg.public_ip, "")
        self.assertEqual(cfg.iface, "eth0")
        self.assertEqual(cfg.nft_table, "cloud_traffic_acct")
        self.assertEqual(cfg.price_per_gb, 0.80)
        self.assertEqual(cfg.bandwidth_limit_mbps, 30.0)
        self.assertEqual(cfg.default_budget_cny, 20.0)

    def test_load_config_env_overrides(self) -> None:
        cfg = load_config(
            {
                "DASH_BIND": "127.0.0.1",
                "DASH_PORT": "13111",
                "DASH_IFACE": "ens3",
                "DASH_ET_IFACE": "mesh0",
                "DASH_PUBLIC_IP": "203.0.113.42",
                "DASH_TITLE": "Edge Monitor",
                "DASH_AVATAR": "EM",
                "DASH_BADGE": "Private",
                "DASH_NFT_TABLE": "custom_acct",
                "DASH_PRICE_PER_GB": "0.95",
                "DASH_BANDWIDTH_MBPS": "50",
                "DASH_BUDGET_CNY": "35",
            }
        )
        self.assertEqual(cfg.bind_port, 13111)
        self.assertEqual(cfg.iface, "ens3")
        self.assertEqual(cfg.et_iface, "mesh0")
        self.assertEqual(cfg.public_ip, "203.0.113.42")
        self.assertEqual(cfg.title, "Edge Monitor")
        self.assertEqual(cfg.avatar, "EM")
        self.assertEqual(cfg.badge, "Private")
        self.assertEqual(cfg.nft_table, "custom_acct")
        self.assertAlmostEqual(cfg.price_per_gb, 0.95)
        self.assertAlmostEqual(cfg.bandwidth_limit_mbps, 50.0)
        self.assertAlmostEqual(cfg.default_budget_cny, 35.0)

    def test_parse_proc_net_dev(self) -> None:
        sample = (
            "Inter-|   Receive                                                |  Transmit\n"
            " face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n"
            "    lo: 1000 10 0 0 0 0 0 0 2000 10 0 0 0 0 0 0\n"
            "  eth0: 123456789 500 0 0 0 0 0 0 987654321 600 0 0 0 0 0 0\n"
        )
        parsed = parse_proc_net_dev(sample)
        self.assertEqual(parsed["lo"], (1000, 2000))
        self.assertEqual(parsed["eth0"], (123456789, 987654321))

    def test_parse_vnstat_json(self) -> None:
        raw = {
            "interfaces": [
                {
                    "name": "eth0",
                    "created": {"timestamp": 1700000000},
                    "updated": {"timestamp": 1766490000},
                    "traffic": {
                        "total": {"rx": 500000, "tx": 900000},
                        "fiveminute": [
                            {
                                "date": {"year": 2026, "month": 12, "day": 23},
                                "time": {"hour": 14, "minute": 5},
                                "timestamp": 1766479500,
                                "rx": 1200,
                                "tx": 3400,
                            }
                        ],
                        "hour": [
                            {
                                "date": {"year": 2026, "month": 12, "day": 23},
                                "time": {"hour": 14, "minute": 0},
                                "timestamp": 1766479200,
                                "rx": 5000,
                                "tx": 9000,
                            }
                        ],
                        "day": [
                            {
                                "date": {"year": 2026, "month": 12, "day": 23},
                                "timestamp": 1766448000,
                                "rx": 20000,
                                "tx": 40000,
                            }
                        ],
                        "month": [
                            {
                                "date": {"year": 2026, "month": 12},
                                "timestamp": 1764547200,
                                "rx": 200000,
                                "tx": 400000,
                            }
                        ],
                    },
                }
            ]
        }
        res = parse_vnstat_json(raw, "eth0", now_local=dt.datetime(2026, 12, 23, 14, 10))
        self.assertTrue(res["ok"])
        self.assertEqual(res["today"], {"rx": 20000, "tx": 40000})
        self.assertEqual(res["month"], {"rx": 200000, "tx": 400000})
        self.assertEqual(res["fiveminute"][0]["key"], "2026-12-23 14:05")
        self.assertEqual(res["fiveminute"][0]["label"], "14:05")
        self.assertEqual(res["hour"][0]["key"], "2026-12-23 14")
        self.assertEqual(res["day_all"][0]["date"], "2026-12-23")

    def test_normalize_service_ledger(self) -> None:
        raw = {
            "version": 1,
            "created_ts": 1700000000,
            "updated_ts": 1766490000,
            "days": {
                "2026-12-23": {
                    "rustdesk-hbbr": {"tx": 1000, "rx": 500},
                    "vpc-internal": {"tx": 700, "rx": 300},
                }
            },
            "months": {
                "2026-12": {
                    "rustdesk-hbbr": {"tx": 5000, "rx": 2500},
                }
            },
            "total": {
                "rustdesk-hbbr": {"tx": 9000, "rx": 4500},
            },
        }
        out = normalize_service_ledger(
            raw,
            states={"rustdesk-hbbr": "active", "other": "system"},
            now_local=dt.datetime(2026, 12, 23, 14, 0),
        )
        self.assertTrue(out["ok"])
        self.assertEqual(out["day_key"], "2026-12-23")
        self.assertEqual(out["today"]["rustdesk-hbbr"], {"tx": 1000, "rx": 500})
        self.assertEqual(out["today"]["vpc-internal"], {"tx": 700, "rx": 300})
        self.assertEqual(out["today"]["ssh"], {"tx": 0, "rx": 0})
        hbbr_meta = next(m for m in out["meta"] if m["id"] == "rustdesk-hbbr")
        self.assertEqual(hbbr_meta["active"], "active")

    def test_resolve_static_asset_prevents_traversal(self) -> None:
        self.assertIsNotNone(resolve_static_asset(DEFAULT_STATIC_DIR, "/"))
        self.assertIsNotNone(resolve_static_asset(DEFAULT_STATIC_DIR, "/css/app.css"))
        self.assertIsNotNone(resolve_static_asset(DEFAULT_STATIC_DIR, "/js/i18n.js?v=1"))
        self.assertIsNone(resolve_static_asset(DEFAULT_STATIC_DIR, "/../src/server.py"))
        self.assertIsNone(resolve_static_asset(DEFAULT_STATIC_DIR, "/%2e%2e/src/server.py"))
        self.assertIsNone(resolve_static_asset(DEFAULT_STATIC_DIR, "/does-not-exist.js"))


class ServerHttpTests(unittest.TestCase):
    def test_http_endpoints_with_demo_fixture(self) -> None:
        fixture = {
            "now_ts": 1766490000,
            "now_str": "2026-12-23 15:00:00",
            "public_ip": "203.0.113.10",
            "system": {
                "hostname": "cloud-edge-01",
                "uptime_sec": 86400,
                "load": [0.12, 0.10, 0.08],
                "mem_total": 2 * 1024 ** 3,
                "mem_used": 512 * 1024 ** 2,
                "mem_pct": 25.0,
            },
            "live": {
                "rx_bps": 120000.0,
                "tx_bps": 450000.0,
                "boot_rx_bytes": 1024 ** 3,
                "boot_tx_bytes": 2 * 1024 ** 3,
                "et_rx_bytes": 100 * 1024 ** 2,
                "et_tx_bytes": 150 * 1024 ** 2,
                "series": [{"t": 1766489998, "rx_bps": 100000.0, "tx_bps": 400000.0}],
            },
            "vnstat": {"ok": True, "today": {"rx": 1000, "tx": 2000}, "month": {"rx": 5000, "tx": 8000}},
            "service_ledger": {"ok": False, "meta": []},
            "peers": [],
        }

        with tempfile.TemporaryDirectory() as tmp:
            demo_file = Path(tmp) / "demo.json"
            demo_file.write_text(json.dumps(fixture), encoding="utf-8")

            cfg = ServerConfig(
                bind_host="127.0.0.1",
                bind_port=0,
                title="Test Cloud Monitor",
                avatar="TC",
                demo_data_path=demo_file,
                static_dir=DEFAULT_STATIC_DIR,
            )
            collector = MetricsCollector(cfg)
            httpd = FreeBindHTTPServer(("127.0.0.1", 0), make_handler(collector, DEFAULT_STATIC_DIR))
            port = httpd.server_address[1]
            thread = threading.Thread(target=httpd.serve_forever, kwargs={"poll_interval": 0.1}, daemon=True)
            thread.start()
            try:
                base = f"http://127.0.0.1:{port}"
                with urllib.request.urlopen(f"{base}/healthz", timeout=3) as r:
                    self.assertEqual(r.status, 200)
                    self.assertEqual(r.read(), b"ok\n")

                with urllib.request.urlopen(f"{base}/", timeout=3) as r:
                    self.assertEqual(r.status, 200)
                    self.assertIn("text/html", r.headers.get("Content-Type", ""))
                    body = r.read().decode("utf-8")
                    self.assertIn('id="langBtn"', body)
                    self.assertIn('id="themeBtn"', body)

                with urllib.request.urlopen(f"{base}/js/i18n.js", timeout=3) as r:
                    self.assertEqual(r.status, 200)
                    self.assertIn("application/javascript", r.headers.get("Content-Type", ""))

                with urllib.request.urlopen(f"{base}/api/stats", timeout=3) as r:
                    self.assertEqual(r.status, 200)
                    payload = json.loads(r.read().decode("utf-8"))
                    self.assertEqual(payload["title"], "Test Cloud Monitor")
                    self.assertEqual(payload["public_ip"], "203.0.113.10")
                    self.assertEqual(payload["system"]["hostname"], "cloud-edge-01")

                with self.assertRaises(urllib.error.HTTPError) as ctx:
                    urllib.request.urlopen(f"{base}/../src/server.py", timeout=3)
                self.assertEqual(ctx.exception.code, 404)
            finally:
                httpd.shutdown()
                httpd.server_close()
                collector.stop()


if __name__ == "__main__":
    unittest.main()
