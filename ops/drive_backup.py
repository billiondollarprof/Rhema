# drive_backup.py
#
# What this file does:
#   Puts this month's text backup (a zip of spreadsheets) into the
#   hospital's own Google Drive, in folders year by year:
#     <Hospital> backups / 2026 / 2026-11 November.zip
#   (request 226b, Anthony 2026-11-17: "create folders year by year...
#   inside of year 2026, a zip file month by month").
#
# How it runs:
#   On GitHub Actions, from .github/workflows/drive-backup.yml, after that
#   workflow has made the zip. It reads from the environment:
#     KEY_SEALED            the hospital's Google key, scrambled by the
#                           StellaXafe connector (only it can open it)
#     CONNECTOR_URL         optional: the connector's address; normally
#                           https://connect.stellaxafe.com
#     ZIP_PATH, MONTH       the zip, and its month, e.g. 2026-11
#     TOP_FOLDER            e.g. "RHEMA backups"
#   The same name in the same folder is replaced, so running twice is safe.
#
# What it must never do:
#   Print the key, a token or anything inside the zip. It prints only the
#   file's name and size. It also never holds the Google app's secret: the
#   connector keeps that (Anthony, 2026-12-01: no Google key in each
#   hospital's accounts).


# ===== 1. Tools =====

# json reads and writes the answers Google sends.
import json
import os
import sys
# urllib is Python's own toolbox for talking to websites.
import urllib.error
import urllib.parse
import urllib.request

# The month names, so 11 becomes "November".
MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
]


# ===== 2. The file's name and its year folder =====

def names_for(month):
    # month is text like "2026-11". split("-") cuts it at the dash.
    year, number = month.split("-")
    # int("11") turns the text into the number 11; the list counts from 0.
    word = MONTHS[int(number) - 1]
    # The year folder, and the file inside it.
    return year, f"{month} {word}.zip"


# ===== 3. Talking to Google (and the connector) =====

def call(url, data=None, token=None, method=None, headers=None, raw=None):
    # One request to Google. data: form fields; raw: bytes sent as they are.
    all_headers = dict(headers or {})
    # Python's own default name tag ("Python-urllib") is refused by the
    # connector's address (HTTP 403, found 2026-12-02), so every request
    # says who it is. setdefault keeps a name the caller already chose.
    all_headers.setdefault("User-Agent", USER_AGENT)
    body = None
    if data is not None:
        body = urllib.parse.urlencode(data).encode()
        all_headers["Content-Type"] = "application/x-www-form-urlencoded"
    if raw is not None:
        body = raw
    if token:
        all_headers["Authorization"] = f"Bearer {token}"
    request = urllib.request.Request(url, data=body, headers=all_headers, method=method)
    with urllib.request.urlopen(request, timeout=120) as answer:
        return json.loads(answer.read() or b"{}")


# The name every request gives itself (see call()).
USER_AGENT = "StellaXafe-backup/1.0"

# The StellaXafe connector: the one place that holds the Google app's secret.
CONNECTOR = "https://connect.stellaxafe.com"


def access_token(sealed_key, connector=CONNECTOR):
    # Hand the scrambled key to the connector. It opens it, trades it with
    # Google, and gives back a pass that works for one hour.
    # json.dumps turns a Python dictionary into JSON text; .encode() makes
    # that text into bytes, which is what a request carries.
    answer = call(
        f"{connector}/drive/token",
        method="POST",
        headers={"Content-Type": "application/json"},
        raw=json.dumps({"key": sealed_key}).encode(),
    )
    # The pass is the only thing we keep from the answer.
    return answer["access_token"]


def find(token, name, parent, folder):
    # Look for one item by name in a folder ("root" is the top of the Drive).
    kind = "mimeType = 'application/vnd.google-apps.folder'" if folder else \
        "mimeType != 'application/vnd.google-apps.folder'"
    # A ' inside a name would break the question, so it is escaped.
    safe = name.replace("'", "\\'")
    question = f"name = '{safe}' and '{parent}' in parents and trashed = false and {kind}"
    url = "https://www.googleapis.com/drive/v3/files?" + urllib.parse.urlencode({
        "q": question, "fields": "files(id)", "spaces": "drive",
    })
    files = call(url, token=token).get("files", [])
    # The first one found, or None (Python's "nothing").
    return files[0]["id"] if files else None


def folder(token, name, parent):
    # The folder if it is there; otherwise it is made.
    found = find(token, name, parent, True)
    if found:
        return found
    made = call(
        "https://www.googleapis.com/drive/v3/files",
        token=token,
        method="POST",
        headers={"Content-Type": "application/json"},
        raw=json.dumps({
            "name": name,
            "mimeType": "application/vnd.google-apps.folder",
            "parents": [parent],
        }).encode(),
    )
    return made["id"]


def upload(token, path, name, parent):
    # Read the whole zip into memory: a month of text is a few MB.
    with open(path, "rb") as file:
        content = file.read()
    existing = find(token, name, parent, False)
    if existing:
        # The same month again: its content is replaced, not doubled.
        call(
            f"https://www.googleapis.com/upload/drive/v3/files/{existing}?uploadType=media",
            token=token, method="PATCH",
            headers={"Content-Type": "application/zip"}, raw=content,
        )
        return len(content)
    # A new file: its name and folder, then its content, in one request.
    edge = "rhema-backup-part"
    about = json.dumps({"name": name, "parents": [parent]}).encode()
    body = (
        f"--{edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n".encode()
        + about
        + f"\r\n--{edge}\r\nContent-Type: application/zip\r\n\r\n".encode()
        + content
        + f"\r\n--{edge}--".encode()
    )
    call(
        "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
        token=token, method="POST",
        headers={"Content-Type": f"multipart/related; boundary={edge}"}, raw=body,
    )
    return len(content)


# ===== 5. The whole job =====

def main():
    environment = os.environ
    month = environment.get("MONTH", "")
    year, name = names_for(month)
    # .get(name, other) reads a setting, or uses "other" when it is not set.
    token = access_token(environment["KEY_SEALED"], environment.get("CONNECTOR_URL", CONNECTOR))
    top = folder(token, environment.get("TOP_FOLDER", "Hospital backups"), "root")
    year_folder = folder(token, year, top)
    size = upload(token, environment["ZIP_PATH"], name, year_folder)
    # Only the name and the size: nothing inside the zip.
    print(f"Saved to Google Drive: {year}/{name} ({size} bytes)")
    # The name, for the workflow to write in the database.
    return name


def describe_problem(problem):
    # The words printed when the job fails: never a key, token or full address.
    if isinstance(problem, urllib.error.HTTPError):
        # A web request was refused. Only the number and the website's name
        # are shown, so we can tell the connector's refusal from Google's.
        # urlsplit cuts an address into parts; .hostname is the website's name.
        return f"FAILED: HTTPError {problem.code} from {urllib.parse.urlsplit(problem.url).hostname}"
    return f"FAILED: {type(problem).__name__}"


if __name__ == "__main__":
    try:
        main()
    except Exception as problem:
        print(describe_problem(problem))
        sys.exit(1)
