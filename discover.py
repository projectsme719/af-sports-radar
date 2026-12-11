"""Runs twice a day. Asks Gemini (with Google Search) for upcoming Afghan sports events. 1 call per run."""
import os, json, re, hashlib, datetime as dt, urllib.request

KEYS = [k.strip() for k in os.environ.get("GEMINI_KEYS", "").split(",") if k.strip()]
MODEL = os.environ.get("GEMINI_MODEL", "gemini-2.5-flash")
OUT = "docs/data/events.json"

def post(url, body):
    req = urllib.request.Request(url, json.dumps(body).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=120) as r:
        return json.load(r)

def ask(prompt):
    body = {"contents": [{"parts": [{"text": prompt}]}], "tools": [{"google_search": {}}]}
    for i, key in enumerate(KEYS, 1):
        try:
            r = post(f"https://generativelanguage.googleapis.com/v1beta/models/{MODEL}:generateContent?key={key}", body)
            return "".join(p.get("text", "") for p in r["candidates"][0]["content"]["parts"])
        except Exception as e:
            print(f"key #{i} failed: {e}")  # try next key
    return ""

now = dt.datetime.now(dt.timezone.utc)
prompt = f"""Current UTC time: {now:%Y-%m-%d %H:%M}.
Search the web (official sites, ESPN, Cricbuzz, UFC/PFL/ONE, FIFA, olympics.com, federation sites).
List confirmed matches/fights/competitions in the next 48 hours that involve Afghanistan national teams
(cricket, football, futsal, etc.) or Afghan / Afghan-origin athletes (MMA, boxing, wrestling, taekwondo, athletics, para-sport, ...).
Return ONLY a JSON array, no other text. Each item:
{{"title": "...", "sport": "...", "start_utc": "YYYY-MM-DDTHH:MM:00Z", "broadcasters": ["TV channel names that air it"], "note": "short"}}
If nothing is confirmed, return []."""

text = ask(prompt)
new = []
m = re.search(r"\[.*\]", text, re.S)
if m:
    try:
        new = json.loads(m.group(0))
    except Exception as e:
        print("could not parse Gemini output:", e)

try:
    old = json.load(open(OUT, encoding="utf-8"))
except Exception:
    old = []

cut = (now - dt.timedelta(hours=6)).strftime("%Y-%m-%dT%H:%M")
events = {e["id"]: e for e in old if e.get("start_utc", "")[:16] >= cut}
for e in new:
    try:
        e["id"] = hashlib.sha1((e["title"] + e["start_utc"]).encode()).hexdigest()[:10]
        e.setdefault("broadcasters", []); e.setdefault("note", ""); e.setdefault("sport", "")
        events[e["id"]] = e
    except Exception:
        continue

json.dump(sorted(events.values(), key=lambda e: e["start_utc"]), open(OUT, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(f"{len(new)} new, {len(events)} total")
