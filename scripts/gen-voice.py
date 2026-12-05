# Records every phrase in the list through the live /api/speak (same voice, same settings as the app).
# Run from the repo root: python3 scripts/gen-voice.py phrases.json   (repeat until nothing is left; BATCH/BUDGET limit one run)
import json, os, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
BASE = os.environ.get("BASE", "https://project-z1b3r.vercel.app")
phrases = json.load(open(sys.argv[1]))
out = "public/voice"; os.makedirs(out, exist_ok=True)
mf = f"{out}/manifest.json"
mp = json.load(open(mf)) if os.path.exists(mf) else {}
end = time.time() + float(os.environ.get("BUDGET", "85"))
def one(t):
    if time.time() > end: return t, b""
    for _ in range(1):
        try:
            req = urllib.request.Request(BASE + "/api/speak", json.dumps({"text": t, "lang": "ar"}).encode(), {"Content-Type": "application/json"})
            a = urllib.request.urlopen(req, timeout=40).read()
            if len(a) > 500: return t, a
        except Exception: time.sleep(1)
    return t, b""
todo = [t for t in phrases if t not in mp]
import threading
lock = threading.Lock()
def work(t):
    t, a = one(t)
    if not a: return
    with lock:
        f = f"p{len(mp):03d}.mp3"
        open(f"{out}/{f}", "wb").write(a); mp[t] = f
        json.dump(mp, open(mf, "w"), ensure_ascii=False, indent=0)
with ThreadPoolExecutor(int(os.environ.get("W", "3"))) as ex: list(ex.map(work, todo))
print(len(mp), "done,", len(phrases) - len(mp), "left,", sum(os.path.getsize(f"{out}/{v}") for v in mp.values()) // 1024, "KB")
