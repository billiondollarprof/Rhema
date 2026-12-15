# error_reports.py
#
# What this file does:
#   It reads, from Cloudflare's logs, the fault notes the staff phones sent
#   in the last 24 hours (request 291, 2026-12-07), and lists them: how many
#   times each fault happened, on which screen, in which app version. The
#   phones send them through the Worker (worker/src/errors.ts), which writes
#   each note as one log line of type "client_error".
#
# How it runs:
#   On GitHub Actions, once a day and by hand (.github/workflows/
#   error-reports.yml), with the Cloudflare key the deploy already uses
#   (CLOUDFLARE_API_TOKEN, which has "Workers Observability" rights).
#   The list goes on the run's summary page. Each fault also becomes a
#   warning, so it shows on the run in GitHub. Faults never turn the run
#   red; a run goes red only if the logs could not be read.
#
# The email (request 327a, 2026-12-15: "Do the email for the reports"):
#   on a day with at least one fault, the same list is emailed to Anthony
#   through Resend, the way the AWS uptime watcher emails him when the site
#   is down. A day with no faults sends nothing. The address is the GitHub
#   secret ERROR_REPORT_EMAIL (the repository is public, so it is not in the
#   code); the key is RESEND_KEY_LIVE. Without either, it says so and only
#   the summary page is written.
#
# What it must never do:
#   Print the key, or print anything from a log line other than the five
#   fields of a note. The notes were cleaned on the phone and again in the
#   Worker, so they hold no names, numbers or emails.


# ===== 1. Tools =====

# os lets us read the key and the account id that GitHub hands to the script.
import os

# json turns Cloudflare's answer (text in JSON format) into Python
# dictionaries and lists.
import json

# sys lets the script stop with an exit code (0 means fine, 1 means failed).
import sys

# time gives the clock, which the 24 hour window is worked out from.
import time

# urllib is Python's built in tool for calling a web address.
import urllib.request


# ===== 2. Settings =====

# The two Workers whose notes we read: the live site and the testing site.
WORKERS = ["rhema-hospital", "rhema-hospital-testing"]

# How far back to look: 24 hours, in milliseconds (Cloudflare counts in ms).
WINDOW_MS = 24 * 60 * 60 * 1000

# Resend's address for sending one email, and who the email says it is from
# (the address the app already sends invitations from).
RESEND_URL = "https://api.resend.com/emails"
SENDER = "Rhema fault reports <no-reply@rhemamedical.app>"

# Cloudflare's address for running a query on the Workers logs.
QUERY_URL = "https://api.cloudflare.com/client/v4/accounts/{account}/workers/observability/telemetry/query"


# ===== 3. Asking Cloudflare for one Worker's notes =====

def fetch_events(account, token, worker, now_ms):
    # The question, in the shape Cloudflare's query wants: the "events" view
    # (single log lines), only from this Worker, only lines that contain the
    # words client_error, in the last 24 hours, at most 2000 lines.
    body = {
        "queryId": "rhema-error-reports",
        "view": "events",
        "limit": 2000,
        "timeframe": {"from": now_ms - WINDOW_MS, "to": now_ms},
        "parameters": {
            "filters": [
                {"key": "$metadata.service", "operation": "eq", "type": "string", "value": worker}
            ],
            "needle": {"value": "client_error", "isRegex": False, "matchCase": True},
        },
    }
    # Build the web request: the address, the question as JSON, and the key.
    request = urllib.request.Request(
        QUERY_URL.format(account=account),
        data=json.dumps(body).encode("utf-8"),
        headers={"Authorization": "Bearer " + token, "Content-Type": "application/json"},
        method="POST",
    )
    # Send it, wait at most 60 seconds, and read the answer as a dictionary.
    with urllib.request.urlopen(request, timeout=60) as response:
        answer = json.loads(response.read().decode("utf-8"))
    # Cloudflare puts the log lines in result -> events -> events.
    # .get(key, {}) means "this part, or an empty one if it is missing".
    return answer.get("result", {}).get("events", {}).get("events", []) or []


# ===== 4. Finding the note inside one log line =====

def note_from_event(event):
    # A log line can come back as a dictionary already, or as text.
    # isinstance(x, dict) asks "is x a dictionary?".
    source = event.get("source")
    if isinstance(source, str):
        # Text: try to read it as JSON. If it is not JSON, it is not a note.
        try:
            source = json.loads(source)
        except ValueError:
            source = None
    # Some answers keep the text in $metadata.message instead.
    if not isinstance(source, dict):
        message = event.get("$metadata", {}).get("message", "")
        try:
            source = json.loads(message)
        except ValueError:
            return None
    # Only our own notes count.
    if not isinstance(source, dict) or source.get("type") != "client_error":
        return None
    # Keep only the five fields of a note, never anything else.
    return {
        "screen": str(source.get("screen", "")),
        "message": str(source.get("message", "")),
        "where": source.get("where", []) if isinstance(source.get("where"), list) else [],
        "build": str(source.get("build", "")),
        "browser": str(source.get("browser", "")),
    }


# ===== 5. Grouping the same fault together =====

def group_notes(notes):
    # The same fault on the same screen is one row, with a count. A
    # dictionary keyed by (screen, message) collects them; a tuple like
    # (a, b) is a fixed pair, which Python can use as a dictionary key.
    groups = {}
    for note in notes:
        key = (note["screen"], note["message"])
        if key not in groups:
            groups[key] = {"count": 0, "builds": set(), "browsers": set(), "where": note["where"]}
        groups[key]["count"] += 1
        groups[key]["builds"].add(note["build"][:7])
        groups[key]["browsers"].add(note["browser"])
    # The most frequent fault first. sorted(..., key=...) sorts by the count;
    # reverse=True puts the biggest first.
    rows = []
    for (screen, message), info in sorted(groups.items(), key=lambda item: item[1]["count"], reverse=True):
        rows.append({
            "screen": screen,
            "message": message,
            "count": info["count"],
            "builds": ", ".join(sorted(info["builds"])),
            "browsers": ", ".join(sorted(info["browsers"])),
            "where": info["where"][:1],
        })
    return rows


# ===== 6. Writing the list =====

def report(worker, rows):
    # The lines for the run's summary page, as a Markdown table.
    lines = ["## " + worker, ""]
    if not rows:
        lines.append("No faults reported in the last 24 hours.")
        return lines
    lines.append("| Times | Screen | Fault | Where in the code | Version | Browser |")
    lines.append("|---|---|---|---|---|---|")
    for row in rows:
        # A | inside a cell would break the table, so it is swapped for /.
        cells = [str(row["count"]), row["screen"], row["message"], " ".join(row["where"]), row["builds"], row["browsers"]]
        lines.append("| " + " | ".join(cell.replace("|", "/") for cell in cells) + " |")
    return lines


# ===== 7. Emailing the list =====

# The plain name of each site, for the email (a dictionary: each Worker's
# name looks up the words a person reads).
SITE_NAMES = {"rhema-hospital": "Live site", "rhema-hospital-testing": "Testing site"}


def email_lines(worker, rows):
    # The same list as the summary page, but as short lines a phone shows
    # well, because a table arrives in an email as bars and dashes.
    lines = [SITE_NAMES.get(worker, worker)]
    if not rows:
        lines.append("No faults reported in the last 24 hours.")
        return lines
    for row in rows:
        # "1 time" or "3 times", so the words read right.
        times = str(row["count"]) + (" time" if row["count"] == 1 else " times")
        lines.append(times + ", on " + row["screen"] + ": " + row["message"])
        lines.append("   " + row["browsers"] + ", version " + row["builds"])
        # Where in the code, only when the phone said.
        if row["where"]:
            lines.append("   Where: " + " ".join(row["where"]))
    return lines


def email_text(lines):
    # The email: a line on top, then the list.
    top = "The staff phones reported faults in the last 24 hours. The list is below."
    return top + "\n\n" + "\n".join(lines) + "\n"


def email_request(key, to, total, lines):
    # The email itself: from, to, a subject with the count, and the text.
    body = {
        "from": SENDER,
        "to": [to],
        # "1 fault note" or "3 fault notes", so the subject reads right.
        "subject": "Rhema: " + str(total) + (" fault note" if total == 1 else " fault notes") + " from staff phones in 24 hours",
        "text": email_text(lines),
    }
    # Build the web request with the Resend key, and send it.
    request = urllib.request.Request(
        RESEND_URL,
        data=json.dumps(body).encode("utf-8"),
        # User-Agent is the name a program gives itself when it calls a web
        # address. Resend's front door turns away Python's own default name
        # (error 1010), so the email never arrived (found 2026-12-15).
        headers={
            "Authorization": "Bearer " + key,
            "Content-Type": "application/json",
            "User-Agent": "rhema-error-reports",
        },
        method="POST",
    )
    # Hand the finished request back, so a test can look at it unsent.
    return request


def send_email(key, to, total, lines):
    # Build the request, then send it.
    request = email_request(key, to, total, lines)
    with urllib.request.urlopen(request, timeout=30) as answer:
        # 200 means Resend took the email.
        return answer.status == 200


# ===== 8. Putting it together =====

def main():
    # The key and the account id, from GitHub's secrets. Never printed.
    token = os.environ.get("CLOUDFLARE_API_TOKEN", "")
    account = os.environ.get("CLOUDFLARE_ACCOUNT_ID", "")
    if not token or not account:
        print("The Cloudflare secrets are not set, so nothing was read.")
        return 1
    # Now, in milliseconds.
    now_ms = int(time.time() * 1000)
    summary = ["# Fault notes from the staff phones, last 24 hours", ""]
    # The same list in short lines, for the email.
    email = []
    # How many fault notes in all, to decide whether to email.
    total = 0
    for worker in WORKERS:
        try:
            events = fetch_events(account, token, worker, now_ms)
        except Exception as problem:
            # The error's type only, so nothing from the answer is printed.
            print("Could not read the logs for " + worker + ": " + type(problem).__name__)
            return 1
        # Turn each log line into a note, and drop lines that are not notes.
        notes = [note for note in (note_from_event(event) for event in events) if note]
        rows = group_notes(notes)
        total += len(notes)
        summary += report(worker, rows) + [""]
        email += email_lines(worker, rows) + [""]
        print(worker + ": " + str(len(notes)) + " fault notes, " + str(len(rows)) + " different faults")
        for row in rows:
            # A warning line GitHub shows on the run's page.
            print("::warning title=" + worker + " fault::" + str(row["count"]) + "x " + row["screen"] + " " + row["message"])
    # Write the summary page, if GitHub gave us one.
    page = os.environ.get("GITHUB_STEP_SUMMARY")
    if page:
        with open(page, "a", encoding="utf-8") as handle:
            handle.write("\n".join(summary) + "\n")
    else:
        print("\n".join(summary))
    # A day with faults: email the list. A failed email is said on the run,
    # but the run stays green, because the list is still on the page.
    key = os.environ.get("RESEND_API_KEY", "")
    to = os.environ.get("ERROR_REPORT_EMAIL", "")
    if total == 0:
        print("No faults, so no email.")
    elif not key or not to:
        print("::notice::The email secrets are not set, so the list was not emailed.")
    else:
        try:
            sent = send_email(key, to, total, email)
        except Exception as problem:
            sent = False
            # The error's type, and its number when there is one (a web
            # error such as 403), so the run says why. getattr reads a
            # value that may be missing, giving "" when it is.
            code = str(getattr(problem, "code", ""))
            print("The email could not be sent: " + type(problem).__name__ + " " + code)
        print("Emailed the list." if sent else "::warning::The list was not emailed.")
    return 0


# Run main() only when the file is run directly, not when a test imports it.
if __name__ == "__main__":
    sys.exit(main())
