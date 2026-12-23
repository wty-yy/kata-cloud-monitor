"""Unit tests for src/ledger.py."""

from __future__ import annotations

import datetime as dt
import json
import tempfile
import unittest
from pathlib import Path

from src.ledger import (
    LedgerConfig,
    apply_counter_deltas,
    atomic_write_json,
    empty_bucket,
    format_target,
    load_host_aliases,
    load_ledger,
    load_ledger_config,
    parse_activity_lines,
    parse_nft_json,
)


class LedgerTests(unittest.TestCase):
    def test_load_ledger_config_defaults(self) -> None:
        cfg = load_ledger_config({})
        self.assertEqual(cfg.nft_table, "cloud_traffic_acct")
        self.assertIsNone(cfg.host_aliases_path)
        self.assertEqual(cfg.host_aliases_inline, "")

    def test_load_host_aliases_from_file_and_inline(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            aliases_path = Path(tmp) / "aliases.json"
            aliases_path.write_text(json.dumps({"198.51.100.10": "edge-hub"}), encoding="utf-8")

            cfg_csv = LedgerConfig(
                host_aliases_path=aliases_path,
                host_aliases_inline="198.51.100.20=workstation-a, 198.51.100.21=laptop-b",
            )
            aliases = load_host_aliases(cfg_csv)
            self.assertEqual(aliases["198.51.100.10"], "edge-hub")
            self.assertEqual(aliases["198.51.100.20"], "workstation-a")
            self.assertEqual(aliases["198.51.100.21"], "laptop-b")

            cfg_json = LedgerConfig(host_aliases_inline='{"198.51.100.30":"gpu-node-01"}')
            self.assertEqual(load_host_aliases(cfg_json), {"198.51.100.30": "gpu-node-01"})

    def test_parse_nft_json_sums_matching_rules(self) -> None:
        doc = {
            "nftables": [
                {
                    "rule": {
                        "comment": "svc:rustdesk-hbbr:tx",
                        "expr": [{"counter": {"packets": 10, "bytes": 4096}}],
                    }
                },
                {
                    "rule": {
                        "comment": "svc:easytier:tx",
                        "expr": [{"counter": {"packets": 2, "bytes": 1000}}],
                    }
                },
                {
                    "rule": {
                        "comment": "svc:easytier:tx",
                        "expr": [{"counter": {"packets": 3, "bytes": 500}}],
                    }
                },
                {
                    "rule": {
                        "comment": "svc:vpc-internal:rx",
                        "expr": [{"counter": {"packets": 5, "bytes": 9999}}],
                    }
                },
                {
                    "rule": {
                        "comment": "unrelated-rule",
                        "expr": [{"counter": {"packets": 1, "bytes": 1234}}],
                    }
                },
            ]
        }
        totals = parse_nft_json(doc)
        self.assertEqual(totals["rustdesk-hbbr"]["tx"], 4096)
        self.assertEqual(totals["easytier"]["tx"], 1500)
        self.assertEqual(totals["vpc-internal"]["rx"], 9999)
        self.assertEqual(totals["ssh"]["tx"], 0)

    def test_apply_counter_deltas_monotonic_and_reset(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            ledger = load_ledger(Path(tmp) / "missing.json")

        ts1 = dt.datetime(2026, 12, 23, 14, 7, 10)
        sample1 = empty_bucket()
        sample1["rustdesk-hbbr"]["tx"] = 1000
        sample1["ssh"]["rx"] = 250
        self.assertTrue(apply_counter_deltas(ledger, sample1, ts1))
        self.assertEqual(ledger["days"]["2026-12-23"]["rustdesk-hbbr"]["tx"], 1000)
        self.assertEqual(ledger["fiveminutes"]["2026-12-23 14:05"]["rustdesk-hbbr"]["tx"], 1000)

        # Normal monotonic increment
        sample2 = empty_bucket()
        sample2["rustdesk-hbbr"]["tx"] = 1600
        sample2["ssh"]["rx"] = 250
        self.assertTrue(apply_counter_deltas(ledger, sample2, ts1))
        self.assertEqual(ledger["days"]["2026-12-23"]["rustdesk-hbbr"]["tx"], 1600)
        self.assertEqual(ledger["total"]["rustdesk-hbbr"]["tx"], 1600)

        # Counter reset (new value < previous value) credits full new value
        sample3 = empty_bucket()
        sample3["rustdesk-hbbr"]["tx"] = 400
        self.assertTrue(apply_counter_deltas(ledger, sample3, ts1))
        self.assertEqual(ledger["days"]["2026-12-23"]["rustdesk-hbbr"]["tx"], 2000)
        self.assertEqual(ledger["total"]["rustdesk-hbbr"]["tx"], 2000)

    def test_parse_activity_lines_and_format_target(self) -> None:
        aliases = {"198.51.100.20": "workstation-a"}
        self.assertEqual(format_target("198.51.100.20:3800", aliases), "workstation-a:3800")
        self.assertEqual(format_target("198.51.100.99:22", aliases), "198.51.100.99:22")

        xray_lines = [
            "2026/12/23 14:15:10.123 from 203.0.113.55:51234 accepted tcp:198.51.100.20:3800 [vless -> direct]",
            "2026/12/23 14:20:00.000 from 203.0.113.55:51235 accepted tcp:198.51.100.20:3800 [vless -> direct]",
            "2026/12/23 14:22:00.000 from 203.0.113.55:51236 accepted tcp:203.0.113.99:443 [vless -> blocked]",
        ]
        hbbr_lines = [
            "[2026-12-23 13:50:00.100 +08:00] INFO Relayrequest abc from [::ffff:203.0.113.80]:40000 got paired",
            "[2026-12-23 14:05:00.100 +08:00] INFO Relay of [::ffff:203.0.113.80]:40000 closed",
        ]
        act = parse_activity_lines(
            xray_lines,
            hbbr_lines,
            host_aliases=aliases,
            now_dt=dt.datetime(2026, 12, 23, 14, 30, 0),
        )
        self.assertEqual(act["2026-12-23 14"]["xray_ports"], {"workstation-a:3800": 2})
        self.assertEqual(act["2026-12-23 13"]["hbbr_sessions"], 1)
        self.assertEqual(act["2026-12-23 13"]["hbbr_sec"], 600)
        self.assertEqual(act["2026-12-23 14"]["hbbr_sessions"], 1)
        self.assertEqual(act["2026-12-23 14"]["hbbr_sec"], 300)

    def test_atomic_write_json(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "nested" / "service_ledger.json"
            atomic_write_json(path, {"version": 1, "ok": True})
            self.assertTrue(path.is_file())
            self.assertEqual(json.loads(path.read_text(encoding="utf-8")), {"version": 1, "ok": True})


if __name__ == "__main__":
    unittest.main()
