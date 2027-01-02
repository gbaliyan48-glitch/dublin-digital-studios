#!/usr/bin/env python3
"""Make a 1200x630 share image for each post on the Latest AI news page.

Reads the cards on latest-ai-news.html and writes assets/og/<slug>.png for any
post that has none yet (the headline, company and date on the brand colours).
Needs Pillow; without it, does nothing. Run from the repository root.
"""
import datetime, html, os, re, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    Image = None

W, H = 1200, 630
FONTS = ["/usr/share/fonts/opentype/inter/Inter-Bold.otf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"]
FONTS_R = ["/usr/share/fonts/opentype/inter/Inter-Medium.otf", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"]


def font(paths, size):
    for p in paths:
        if os.path.exists(p):
            return ImageFont.truetype(p, size)
    return ImageFont.load_default()


def wrap(draw, text, f, width):
    lines, line = [], ""
    for w in text.split():
        t = (line + " " + w).strip()
        if draw.textlength(t, font=f) <= width:
            line = t
        else:
            lines.append(line)
            line = w
    lines.append(line)
    return lines


def make(slug, title, company, date):
    out = f"assets/og/{slug}.png"
    if os.path.exists(out):
        return False
    img = Image.new("RGB", (W, H), "#111111")
    d = ImageDraw.Draw(img)
    d.rectangle([0, 0, 16, H], fill="#FFD600")
    small = font(FONTS_R, 30)
    d.text((80, 70), f"AI NEWS  ·  {company.upper()}", font=small, fill="#FFD600")
    for size in (68, 60, 54, 48):
        f = font(FONTS, size)
        lines = wrap(d, title, f, W - 160)
        if len(lines) <= 4:
            break
    y = 150
    for ln in lines:
        d.text((80, y), ln, font=f, fill="#FFFFFF")
        y += int(size * 1.18)
    when = datetime.date.fromisoformat(date).strftime("%-d %B %Y")
    d.text((80, H - 100), f"Dublin Digital Studios  ·  {when}", font=small, fill="#C8C6C5")
    if os.path.exists("assets/dds-logo-square.png"):
        logo = Image.open("assets/dds-logo-square.png").convert("RGBA").resize((72, 72))
        img.paste(logo, (W - 152, H - 122), logo)
    img.save(out, optimize=True)
    return True


def company_of(slug):
    import ai_news
    name = ai_news.company(slug)
    return "2026 round-up" if slug.startswith("biggest-ai-changes-") else name


def main():
    if Image is None:
        return
    page = open("latest-ai-news.html", encoding="utf-8").read().split("<!-- ai-news:cards -->", 1)[1]
    for slug, date, title in re.findall(r'<a class="card" href="/blog/([^"]+)">.*?<time datetime="([0-9-]+)">.*?<h2>(.*?)</h2>', page, re.S):
        if os.path.exists(f"blog/{slug}.html") and make(slug, html.unescape(title), company_of(slug), date):
            print(slug)


if __name__ == "__main__":
    main()
