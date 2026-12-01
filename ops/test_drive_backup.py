# test_drive_backup.py: checks for drive_backup.py (request 226b).
#
# Run with: python3 -m unittest discover -s ops -p "test_*.py"

import json
import unittest

import drive_backup


class NamesTest(unittest.TestCase):

    # The year folder, and the month's file inside it.
    def test_month_names(self):
        self.assertEqual(drive_backup.names_for("2026-11"), ("2026", "2026-11 November.zip"))
        self.assertEqual(drive_backup.names_for("2027-01"), ("2027", "2027-01 January.zip"))


class ConnectorTest(unittest.TestCase):

    # The scrambled key goes to the connector, and only the pass comes back.
    def test_access_token_asks_the_connector(self):
        seen = {}

        def fake_call(url, **kwargs):
            seen["url"] = url
            seen["body"] = json.loads(kwargs["raw"])
            return {"access_token": "pass-1", "expires_in": 3599}

        original = drive_backup.call
        drive_backup.call = fake_call
        try:
            token = drive_backup.access_token("scrambled", "https://c.test")
        finally:
            drive_backup.call = original
        self.assertEqual(token, "pass-1")
        self.assertEqual(seen["url"], "https://c.test/drive/token")
        self.assertEqual(seen["body"], {"key": "scrambled"})

    # This file holds no Google secret and no unscrambling any more.
    def test_no_google_secret_here(self):
        source = open(drive_backup.__file__).read()
        self.assertNotIn("GOOGLE_CLIENT_SECRET", source.split("# ===== 1. Tools")[1])
        self.assertFalse(hasattr(drive_backup, "unseal"))


if __name__ == "__main__":
    unittest.main()
