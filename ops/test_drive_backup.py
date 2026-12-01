# test_drive_backup.py: checks for drive_backup.py (request 226b).
#
# Run with: python3 -m unittest discover -s ops -p "test_*.py"

import json
import unittest
import urllib.error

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


class RequestNameTest(unittest.TestCase):

    # Every request carries our own name, not Python's default one.
    def test_request_gives_its_own_name(self):
        import urllib.request
        seen = {}

        class Answer:
            def __enter__(self):
                return self

            def __exit__(self, *details):
                return False

            def read(self):
                return b"{}"

        def fake_open(request, timeout=0):
            seen["name"] = request.get_header("User-agent")
            return Answer()

        original = urllib.request.urlopen
        urllib.request.urlopen = fake_open
        try:
            drive_backup.call("https://example.test/x")
        finally:
            urllib.request.urlopen = original
        self.assertEqual(seen["name"], "StellaXafe-backup/1.0")


class FailureWordsTest(unittest.TestCase):

    # A refused request names the number and the website, and nothing else.
    def test_refusal_shows_only_code_and_website(self):
        problem = urllib.error.HTTPError("https://connect.example/drive/token?x=secret", 403, "no", {}, None)
        words = drive_backup.describe_problem(problem)
        self.assertEqual(words, "FAILED: HTTPError 403 from connect.example")
        self.assertNotIn("secret", words)

    # Any other problem names only its kind.
    def test_other_problem_names_only_its_kind(self):
        self.assertEqual(drive_backup.describe_problem(KeyError("the-key")), "FAILED: KeyError")


if __name__ == "__main__":
    unittest.main()
