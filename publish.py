"""Runs every ~10 min. Picks events about to start, finds fresh stream links from iptv-org, posts to Telegram, updates the mini app data."""
import os, json, re, html, unicodedata, datetime as dt, urllib.request

D = "docs/data/"
TOKEN, CHAT = os.environ.get("TG_TOKEN"), os.environ.get("TG_CHAT")
SITE = os.environ.get("SITE_URL", "")
KABUL = dt.timezone(dt.timedelta(hours=4, minutes=30))

def load(p, default):
    try: return json.load(open(p, encoding="utf-8"))
    except Exception: return default

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "afg-sports"}), timeout=90) as r:
        return json.load(r)

def norm(s):
    s = unicodedata.normalize("NFKD", (s or "").lower()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def find_links(broadcasters, cache={}):
    if not cache:
        cache["ch"] = get("https://iptv-org.github.io/api/channels.json")
        cache["st"] = get("https://iptv-org.github.io/api/streams.json")
    ids = set()
    for b in broadcasters:
        nb = norm(b)
        if len(nb) < 3: continue
        for c in cache["ch"]:
            names = [norm(c.get("name"))] + [norm(a) for a in c.get("alt_names", [])]
            if any(n and (nb in n or n in nb) for n in names):
                ids.add(c["id"])
    out = []
    for s in cache["st"]:
        if s.get("channel") in ids:
            out.append({"name": s.get("title") or s["channel"], "url": s["url"], "q": s.get("quality") or ""})
    out.sort(key=lambda x: (x["url"].startswith("http:"), x["q"] == ""))  # https first
    return out[:5]

def tg(text):
    body = json.dumps({"chat_id": CHAT, "text": text, "parse_mode": "HTML", "disable_web_page_preview": True}).encode()
    req = urllib.request.Request(f"https://api.telegram.org/bot{TOKEN}/sendMessage", body, {"Content-Type": "application/json"})
    urllib.request.urlopen(req, timeout=30).read()

now = dt.datetime.now(dt.timezone.utc)
events = load(D + "events.json", [])
state = load(D + "state.json", {})

for e in events:
    start = dt.datetime.strptime(e["start_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    mins = (start - now).total_seconds() / 60
    if e["id"] in state or not (-60 <= mins <= 30):
        continue
    try:
        links = find_links(e.get("broadcasters", []))
    except Exception as ex:
        print("iptv-org fetch failed:", ex); continue
    state[e["id"]] = {"links": links}
    lines = [f"🏅 <b>{html.escape(e['title'])}</b>", f"🕐 {start.astimezone(KABUL):%H:%M} (کابل)"]
    if e.get("broadcasters"): lines.append("📺 " + "، ".join(html.escape(b) for b in e["broadcasters"]))
    for l in links:
        lines.append(f"▶️ <a href=\"{html.escape(l['url'])}\">{html.escape(l['name'])}</a> {l['q']}")
    if not links: lines.append("لینکی برای این شبکه‌ها پیدا نشد.")
    if SITE: lines.append(f"\n🔗 {SITE}")
    if TOKEN and CHAT:
        try: tg("\n".join(lines))
        except Exception as ex: print("telegram failed:", ex)

feed = []
for e in events:
    start = dt.datetime.strptime(e["start_utc"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=dt.timezone.utc)
    if -4 * 60 <= (start - now).total_seconds() / 60 <= 48 * 60:
        feed.append({**e, "links": state.get(e["id"], {}).get("links", [])})

json.dump(state, open(D + "state.json", "w"), indent=1)
json.dump(feed, open(D + "feed.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print("feed:", len(feed))
