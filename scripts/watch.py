# watch.py <outdir> <seconds> [keys...]: presses keys, then samples the front display; logs when the top text row changes
# (= a new lyric line), saves a frame every 30 s and the last frames.
import base64, sys, time, urllib.request, hashlib
from pathlib import Path
from PIL import Image
BAR = "http://10.0.4.20/api"
out, secs, keys = Path(sys.argv[1]), float(sys.argv[2]), sys.argv[3:]
out.mkdir(parents=True, exist_ok=True)
for k in keys:
    urllib.request.urlopen(urllib.request.Request(f"{BAR}/input?key={k}", method="POST"), timeout=5).read()
t0 = time.perf_counter()
def grab():
    raw = base64.b64decode(urllib.request.urlopen(BAR + "/screen?display=0", timeout=5).read())
    rgb = bytearray(raw); rgb[0::3], rgb[2::3] = raw[2::3], raw[0::3]
    return Image.frombytes("RGB", (72, 16), bytes(rgb))
prev, changes, nxt = None, [], 0
while (t := time.perf_counter() - t0) < secs:
    img = grab()
    top = hashlib.md5(img.crop((0, 0, 72, 9)).tobytes()).hexdigest()
    if top != prev:
        changes.append(round(t, 2))
        prev = top
    if t >= nxt:
        img.resize((720, 160), Image.NEAREST).save(out / f"f{int(t):03d}.png")
        nxt += 30
    time.sleep(0.15)
print("top-row changes:", len(changes))
print(" ".join(str(c) for c in changes))
