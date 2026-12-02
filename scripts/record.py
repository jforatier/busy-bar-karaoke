# record.py <out.gif> <seconds> [keys...]: presses keys, then captures the front display for N seconds into an LED GIF.
# Also prints the timestamps of frames where the screen changed, for timing checks.
import base64, sys, time, urllib.request
from PIL import Image, ImageDraw
BAR = "http://10.0.4.20/api"
out, secs, keys = sys.argv[1], float(sys.argv[2]), sys.argv[3:]
for k in keys:
    urllib.request.urlopen(urllib.request.Request(f"{BAR}/input?key={k}", method="POST"), timeout=5).read()
    time.sleep(0.4)
def grab():
    raw = base64.b64decode(urllib.request.urlopen(BAR + "/screen?display=0", timeout=5).read())
    rgb = bytearray(raw); rgb[0::3], rgb[2::3] = raw[2::3], raw[0::3]
    return Image.frombytes("RGB", (72, 16), bytes(rgb))
def led(img, cell=8, dot=6):
    o = Image.new("RGB", (576, 128), (12, 12, 14)); d = ImageDraw.Draw(o)
    for y in range(16):
        for x in range(72):
            c = img.getpixel((x, y)); d.rectangle([x*cell+1, y*cell+1, x*cell+dot, y*cell+dot], fill=c if sum(c) > 30 else (24, 24, 28))
    return o
shots, t0 = [], time.perf_counter()
while (t := time.perf_counter() - t0) < secs:
    shots.append((t, grab()))
frames = [led(i) for _, i in shots]
durs = [max(20, int(1000 * (b[0] - a[0]))) for a, b in zip(shots, shots[1:])] + [500]
frames[0].save(out, save_all=True, append_images=frames[1:], duration=durs, loop=0, optimize=True)
prev = None
for t, img in shots:
    b = img.tobytes()
    if b != prev:
        print(f"{t:6.2f}s changed")
    prev = b
print(len(shots), "frames")
