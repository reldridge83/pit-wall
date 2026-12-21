"""Refresh the embedded race list from data/archive.json before packaging."""
from pathlib import Path
import json
import re

root = Path(__file__).resolve().parent.parent
races = json.loads((root / "data/archive.json").read_text())["races"]
assert races and len({entry["id"] for entry in races}) == len(races)
source = root / "app.js"
replacement = "const bundledRaceCatalog=" + json.dumps(races, ensure_ascii=False, separators=(",", ":")) + ";"
updated, n = re.subn(r"^const bundledRaceCatalog=.*;$", lambda _: replacement, source.read_text(), flags=re.MULTILINE)
assert n == 1, "Embedded race catalogue not found."
source.write_text(updated)
print(f"Synchronized {len(races)} races.")
