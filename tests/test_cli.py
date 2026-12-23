"""Unit tests for src/cli.py."""

from __future__ import annotations

import unittest

from src.cli import fmt_b, fmt_bps, fmt_cny, render_summary, resolve_base_url


class CliTests(unittest.TestCase):
    def test_formatters(self) -> None:
        self.assertEqual(fmt_b(512), "512 B")
        self.assertEqual(fmt_b(2048), "2.00 KB")
        self.assertEqual(fmt_b(1024 ** 3), "1.00 GB")
        self.assertEqual(fmt_bps(500), "500 bps")
        self.assertEqual(fmt_bps(250000), "250.0 Kbps")
        self.assertEqual(fmt_bps(12_500_000), "12.50 Mbps")
        self.assertEqual(fmt_cny(0, 0.80), "CNY 0.00")
        self.assertEqual(fmt_cny(1024 ** 3, 0.80), "CNY 0.80")

    def test_resolve_base_url_priority(self) -> None:
        self.assertEqual(resolve_base_url(None, {}), "http://127.0.0.1:1111")
        self.assertEqual(
            resolve_base_url(None, {"KATA_CLOUD_MONITOR_URL": "http://127.0.0.1:13111/"}),
            "http://127.0.0.1:13111",
        )
        self.assertEqual(
            resolve_base_url(None, {"DASH_URL": "http://127.0.0.1:13111/"}),
            "http://127.0.0.1:13111",
        )
        self.assertEqual(
            resolve_base_url("http://127.0.0.1:9999/", {"DASH_URL": "http://127.0.0.1:13111"}),
            "http://127.0.0.1:9999",
        )

    def test_render_summary(self) -> None:
        data = {
            "title": "Kata Cloud Monitor",
            "public_ip": "203.0.113.10",
            "now_str": "2026-12-23 15:00:00",
            "default_price_per_gb": 0.80,
            "live": {"tx_bps": 2_400_000, "rx_bps": 800_000},
            "system": {"mem_pct": 31.2, "load": [0.15, 0.12, 0.09]},
            "service_ledger": {
                "ok": True,
                "day_key": "2026-12-23",
                "month_key": "2026-12",
                "meta": [
                    {"id": "rustdesk-hbbr", "active": "active"},
                    {"id": "ssh", "active": "active"},
                ],
                "today": {
                    "rustdesk-hbbr": {"tx": 1024 ** 3, "rx": 256 * 1024 ** 2},
                    "ssh": {"tx": 0, "rx": 1024 ** 2},
                    "vpc-internal": {"tx": 512 * 1024 ** 2, "rx": 1024 ** 2},
                },
                "month": {
                    "rustdesk-hbbr": {"tx": 4 * 1024 ** 3, "rx": 1024 ** 3},
                    "ssh": {"tx": 0, "rx": 5 * 1024 ** 2},
                    "vpc-internal": {"tx": 1024 ** 3, "rx": 1024 ** 2},
                },
            },
        }
        out = render_summary(data, "http://127.0.0.1:1111")
        self.assertIn("Kata Cloud Monitor (203.0.113.10 / 2026-12-23 15:00:00)", out)
        self.assertIn("Web UI     : http://127.0.0.1:1111", out)
        self.assertIn("TX 2.40 Mbps | RX 800.0 Kbps", out)
        self.assertIn("Today (2026-12-23) Billable Public TX: 1.00 GB (CNY 0.80)", out)
        self.assertIn("VPC Free Excluded: 512.00 MB", out)
        self.assertIn("rustdesk-hbbr", out)


if __name__ == "__main__":
    unittest.main()
