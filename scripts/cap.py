# cap.py <out.png> [keys...]: presses keys via /api/input, then captures the front display (LED style).
import base64, sys, time, urllib.request
from PIL import Image, ImageDraw
BAR = "http://10.0.4.20/api"
for k in sys.argv[2:]:
    urllib.request.urlopen(urllib.request.Request(f"{BAR}/input?key={k}", method="POST"), timeout=5).read()
    time.sleep(0.6)
time.sleep(0.4)
raw = base64.b64decode(urllib.request.urlopen(BAR + "/screen?display=0", timeout=5).read())
rgb = bytearray(raw); rgb[0::3], rgb[2::3] = raw[2::3], raw[0::3]
img = Image.frombytes("RGB", (72, 16), bytes(rgb))
out = Image.new("RGB", (720, 160), (12, 12, 14)); d = ImageDraw.Draw(out)
for y in range(16):
    for x in range(72):
        c = img.getpixel((x, y)); c = c if sum(c) > 30 else (24, 24, 28)
        d.rectangle([x*10+1, y*10+1, x*10+8, y*10+8], fill=c)
out.save(sys.argv[1])
