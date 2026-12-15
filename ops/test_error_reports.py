# test_error_reports.py
#
# Checks error_reports.py without calling Cloudflare: that it finds our notes
# in a log line, ignores everything else, and groups the same fault.

# unittest is Python's built in tool for writing tests.
import unittest

# json lets the tests build a log line the way Cloudflare can return it.
import json

# The functions being tested.
from error_reports import group_notes, note_from_event, report

# One note, as the Worker writes it.
NOTE = {
    "type": "client_error",
    "screen": "/patients/",
    "message": "TypeError: x is undefined",
    "where": ["/_next/static/chunks/main-abc.js:4:56"],
    "build": "da28609be9b29ea876a5c69223c66b176944d063",
    "browser": "Chrome Android",
}


class NoteFromEvent(unittest.TestCase):
    def test_reads_a_note_kept_as_a_dictionary(self):
        self.assertEqual(note_from_event({"source": NOTE})["screen"], "/patients/")

    def test_reads_a_note_kept_as_text_in_the_message(self):
        event = {"source": "", "$metadata": {"message": json.dumps(NOTE)}}
        self.assertEqual(note_from_event(event)["message"], "TypeError: x is undefined")

    def test_ignores_other_log_lines(self):
        self.assertIsNone(note_from_event({"source": {"type": "something else"}}))
        self.assertIsNone(note_from_event({"$metadata": {"message": "Call attention push for call 3"}}))

    def test_keeps_only_the_five_fields(self):
        leaky = dict(NOTE, extra="must never be printed")
        self.assertNotIn("extra", note_from_event({"source": leaky}))


class GroupAndReport(unittest.TestCase):
    def test_the_same_fault_is_one_row_with_a_count(self):
        note = note_from_event({"source": NOTE})
        other = dict(note, screen="/bills/")
        rows = group_notes([note, note, other])
        self.assertEqual([row["count"] for row in rows], [2, 1])
        self.assertEqual(rows[0]["builds"], "da28609")

    def test_no_faults_says_so(self):
        self.assertIn("No faults reported in the last 24 hours.", report("rhema-hospital", []))


if __name__ == "__main__":
    unittest.main()


# ===== The email (request 327a) =====

# email_text is the part of the email we can check without sending.
from error_reports import email_text, email_request, email_lines


class EmailText(unittest.TestCase):
    def test_email_text_carries_the_list(self):
        # The email holds the same lines as the summary page.
        text = email_text(["# Fault notes", "", "| 2 | /lab/result/ | boom |"])
        self.assertIn("| 2 | /lab/result/ | boom |", text)
        self.assertTrue(text.startswith("The staff phones reported faults"))


class EmailRequest(unittest.TestCase):
    def test_the_request_gives_its_own_name(self):
        # Resend turns away Python's default name, so the request names itself.
        request = email_request("key", "reports@example.com", 1, ["# Fault notes"])
        self.assertEqual(request.get_header("User-agent"), "rhema-error-reports")

    def test_the_subject_says_note_for_one(self):
        # One fault note is "1 fault note", not "1 fault notes".
        request = email_request("key", "reports@example.com", 1, [])
        self.assertIn("1 fault note from", json.loads(request.data)["subject"])


class EmailLines(unittest.TestCase):
    def test_a_fault_is_short_lines_not_a_table(self):
        # The live site's fault reads as plain lines, with no table bars.
        rows = [{"count": 1, "screen": "/install/", "message": "Script error.", "where": [], "builds": "bffceb4", "browsers": "Safari iPhone"}]
        lines = email_lines("rhema-hospital", rows)
        self.assertEqual(lines[0], "Live site")
        self.assertEqual(lines[1], "1 time, on /install/: Script error.")
        self.assertEqual(lines[2], "   Safari iPhone, version bffceb4")
        self.assertNotIn("|", "".join(lines))

    def test_no_faults_says_so(self):
        # A quiet site says so in one line.
        self.assertEqual(email_lines("rhema-hospital-testing", []), ["Testing site", "No faults reported in the last 24 hours."])
