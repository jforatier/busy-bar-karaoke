"""The repository's social preview (1280×640): the title written by the bar in its own font, then the real captures.
Also renders docs/media/back.png (the README's back-display image) from screenshots/back-1.png.

  python -I scripts/social.py docs/media/social-preview.png     # from the repo root, bar on USB

Draws "KARAOKE" in rainbow letters on the front display (the app is quit first), captures it, and lays it out with
screenshots/front-1.png and back-1.png as LED dots. The subtitle font is a system one (Segoe UI or Arial bold).
"""
import base64, json, sys, time, urllib.request
from PIL import Image, ImageDraw, ImageFont

BAR = "http://10.0.4.20/api"
APP = "net.foratier.karaoke"
RAINBOW = ["#FF3D8BFF", "#FFB000FF", "#FFE14DFF", "#3DDC84FF", "#3DDCFFFF", "#B04DFFFF", "#FF3D8BFF"]
BG, OFF = (12, 12, 16), (26, 26, 32)


def call(method, path, body=None):
    req = urllib.request.Request(BAR + path, data=json.dumps(body).encode() if body else None, method=method,
                                 headers={"Content-Type": "application/json"})
    try:
        return urllib.request.urlopen(req, timeout=8).read()
    except Exception as err:  # quit answers an error when no app runs
        return str(err).encode()


def title_capture():
    """KARAOKE in extra_large, one rainbow colour per letter, captured from the front display."""
    call("POST", "/apps/quit")
    call("DELETE", f"/display/draw?application_name={APP}")
    time.sleep(0.5)
    x, els = 36 - 31, []
    for k, ch in enumerate("KARAOKE"):
        els.append({"id": f"t{k}", "type": "text", "text": ch, "font": "extra_large", "x": x, "y": 1,
                    "align": "top_left", "color": RAINBOW[k], "z_index": 0})
        x += 9
    call("POST", "/display/draw", {"application_name": APP, "priority": 60, "elements": els})
    time.sleep(0.8)
    raw = base64.b64decode(urllib.request.urlopen(BAR + "/screen?display=0", timeout=8).read())
    rgb = bytearray(raw)
    rgb[0::3], rgb[2::3] = raw[2::3], raw[0::3]  # the capture is BGR
    call("DELETE", f"/display/draw?application_name={APP}")
    return Image.frombytes("RGB", (72, 16), bytes(rgb))


def leds(img, k):
    """An image as LED dots, k px per pixel."""
    img = img.convert("RGB")
    out = Image.new("RGB", (img.width * k, img.height * k), BG)
    d = ImageDraw.Draw(out)
    for y in range(img.height):
        for x in range(img.width):
            c = img.getpixel((x, y))
            d.rectangle([x * k, y * k, x * k + k - 2, y * k + k - 2], fill=c if sum(c) > 24 else OFF)
    return out


def font(size):
    for name in ("segoeuib.ttf", "arialbd.ttf"):
        try:
            return ImageFont.truetype(name, size)
        except OSError:
            pass
    return ImageFont.load_default()


def main():
    out = sys.argv[1]
    card = Image.new("RGB", (1280, 640), BG)
    d = ImageDraw.Draw(card)
    card.paste(leds(title_capture(), 8), (64, 56))
    d.text((64, 214), "Sing along on both sides of your BUSY Bar", font=font(40), fill=(240, 240, 240))
    d.text((64, 268), "Seven public-domain songs · lyrics in sync · open source", font=font(28), fill=(150, 150, 160))
    card.paste(leds(Image.open("screenshots/front-1.png"), 8), (64, 380))
    d.text((64, 520), "front", font=font(22), fill=(110, 110, 120))
    back = leds(Image.open("screenshots/back-1.png"), 3)
    card.paste(back, (1280 - 64 - back.width, 334))
    d.text((1280 - 64 - back.width, 580), "back", font=font(22), fill=(110, 110, 120))
    card.save(out, optimize=True)
    leds(Image.open("screenshots/back-1.png"), 4).save("docs/media/back.png", optimize=True)
    print(f"social preview: {out}")


if __name__ == "__main__":
    main()
