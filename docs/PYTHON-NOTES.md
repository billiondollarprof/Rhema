# Python notes

Every Python idea used in this repo, in the order it first appeared, with
the file where you can see it working. Read this to revise.

| Idea | Plain meaning | First seen in |
|---|---|---|
| `#` comment | A note for people. Python skips it. | `checks/copy_check.py` |
| `import` | Load a toolbox that comes with Python. | `checks/copy_check.py` |
| `from X import Y` | From toolbox X, take only tool Y. | `checks/copy_check.py` |
| list `[...]` | A row of values, in order. | `checks/copy_check.py` |
| dictionary `{a: b}` | A list of pairs: a thing, and its name or value. | `checks/copy_check.py` |
| `def` | Start a function: a named set of steps to run later. | `checks/copy_check.py` |
| `for ... in ...` | Do the same steps once for each item. | `checks/copy_check.py` |
| `enumerate` | Give each item together with its number. | `checks/copy_check.py` |
| `if` | Only do the next steps when something is true. | `checks/copy_check.py` |
| `in` | Ask: is this inside that? | `checks/copy_check.py` |
| f-string `f"..."` | Text with values dropped in through `{curly brackets}`. | `checks/copy_check.py` |
| `return` | Hand an answer back from a function. | `checks/copy_check.py` |
| `continue` | Skip to the next item in the loop. | `checks/copy_check.py` |
| `len()` | Count the items in a list. | `checks/copy_check.py` |
| `sys.exit(1)` | Stop and tell the computer "this failed". | `checks/copy_check.py` |
| `if __name__ == "__main__":` | Only run this when the file is run directly. | `checks/copy_check.py` |
| `os.environ.get("NAME", "")` | Read a value GitHub put in the environment, or `""` if it is missing. | `ops/supabase_check.py` |
| `with ... as ...:` | Open something, use it, and close it again by itself at the end. | `ops/supabase_check.py` |
| `json.loads(text)` | Turn JSON text into Python lists and dictionaries. | `ops/supabase_check.py` |
| `.get("key", [])` on a dictionary | Look up a key, with a safe default if it is not there. | `ops/supabase_check.py` |
| `list[0]` | The first item in a list. Counting starts at 0. | `ops/supabase_check.py` |
| `subprocess.run([...])` | Run another program from Python and collect its answer. | `ops/supabase_check.py` |
| `!=` | "Is not equal to". | `ops/supabase_check.py` |
| `[]` then `.append(x)` | Start an empty list, then add one item to its end. | `ops/supabase_check.py` |
| `.items()` on a dictionary | Give each pair (the name and its value) one at a time, for a loop. | `ops/supabase_check.py` |
| `str(x)` | Turn a number or `True`/`False` into text, so it can join other text. | `ops/supabase_check.py` |
| `if ... else` | Do one set of steps when something is true, and the other set when it is not. | `ops/supabase_check.py` |
| `try` ... `except` | Try some steps. If one fails, run the `except` steps instead of stopping. | `aws/uptime_watcher.py` |
| `try` ... `else` | Steps that run only when the `try` did not fail. | `aws/uptime_watcher.py` |
| default value in a function, `name=value` | If nobody gives this value, use the one written here. | `aws/uptime_watcher.py` |
| a function as a value | A function can be handed to another function, like a tool passed along. The tests hand in a pretend one. | `aws/uptime_watcher.py` |
| `lambda site: ...` | A tiny function written in one line, with no name. | `aws/uptime_watcher.py` |
| `class` | A bundle of functions and values that belong together. `self` means this bundle. | `aws/uptime_watcher.py` |
| `isinstance(x, dict)` | Ask: is this a dictionary? | `aws/uptime_watcher.py` |
| `ThreadPoolExecutor` and `.map` | Do the same job for many items at the same time, then collect the answers in order. | `aws/uptime_watcher.py` |
| `unittest` | Python's own tool for tests: each test is a function that checks one thing. | `aws/test_uptime_watcher.py` |
| `a, b = x.split("-")` | Cut text at each "-", and put the pieces into two names at once. | `ops/drive_backup.py` |
| slicing `raw[:12]`, `raw[12:]` | The first 12 items, and everything after them. | `ops/drive_backup.py` |
| `hashlib.sha256(...).digest()` | Make a fixed fingerprint of some text, as 32 raw bytes. | `ops/drive_backup.py` |
| `base64` | Turn raw bytes into plain letters, and back again, so they can travel as text. | `ops/drive_backup.py` |
| bytes `b"..."` | Raw bytes, not letters. `.decode()` turns them into text. | `ops/drive_backup.py` |
| `None` | "Nothing here." Python's empty value. | `ops/drive_backup.py` |
| `urllib.request` | Python's own tool for sending a request to a web address. | `ops/drive_backup.py` |
| `open(path, "rb")` | Open a file to read its raw bytes. | `ops/drive_backup.py` |
| a tuple `(screen, message)` | A fixed pair of values. It can be a dictionary key, so the same pair is counted together. | `ops/error_reports.py` |
| `set()` and `.add(x)` | A collection that keeps each value once, however often it is added. | `ops/error_reports.py` |
| `sorted(..., key=..., reverse=True)` | Sort by the value the key picks out, biggest first. | `ops/error_reports.py` |
| `[x for x in items if x]` | Build a new list from another in one line, keeping only the items that pass the test. | `ops/error_reports.py` |
| `getattr(thing, "code", "")` | Read a value from something that may not have it, giving the default (here `""`) when it is missing. | `ops/error_reports.py` |
| `"User-Agent"` header | The name a program gives itself when it calls a web address. Some sites turn away Python's default name. | `ops/error_reports.py` |
| `"a" if test else "b"` | Pick one of two values in one line: the first when the test is true, the second when it is not. | `ops/error_reports.py` |
| `re.sub(pattern, new, text)` | Find every piece of text with a certain shape and swap it. `\s+` means "one space or more". | `ops/medicine_catalogue.py` (amaraMED) |
| `glob.glob("folder/p*.json")` | List every file whose name fits. `*` stands for any letters. | `ops/medicine_catalogue.py` (amaraMED) |
| `html.unescape(text)` | Turn web codes such as `&#039;` back into the sign they stand for. | `ops/medicine_catalogue.py` (amaraMED) |
| `csv.DictWriter` | Write a table file (CSV) from dictionaries, one row each, with named columns. | `ops/medicine_catalogue.py` (amaraMED) |
