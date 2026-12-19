#!/usr/bin/env python3
"""Website design gallery: one source for the three-row auto-scrolling gallery.

Run from the repo root:  python3 scripts/design_gallery.py
It writes (or refreshes) the gallery between <!-- dg:start --> and <!-- dg:end -->
on the homepage (inside #web-dev, both the static copy and the dc-tpl template)
and on the market pages listed in PAGES, and links /assets/design-gallery.css.
Images live in /assets/img/web-design-gallery/ as wd-<name>-360.webp and -640.webp.
"""
import hashlib, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
IMG = "/assets/img/web-design-gallery/wd-{n}-{w}.webp"

# name, tag shown on the card, alt text, width and height of the 640 file
D = {
 "travel-adventure": ("TRAVEL", "Travel and adventure website design with mountain lake photography", 1137),
 "freight-logistics": ("LOGISTICS", "Global freight and shipping company website design", 480),
 "wellness-coaching": ("WELLNESS", "Wellness and mental health coaching website design", 889),
 "ev-showroom": ("AUTOMOTIVE", "Electric car showroom landing page design", 1162),
 "holiday-home-booking": ("HOSPITALITY", "Holiday home and property booking website design", 640),
 "startup-consulting": ("STARTUP", "Startup strategy consulting website design", 1000),
 "luxury-real-estate": ("REAL ESTATE", "Luxury property and real estate agency website design", 1137),
 "tech-startup": ("TECH", "Technology startup website design with a bold blue hero", 360),
 "dental-clinic": ("HEALTHCARE", "Dental clinic website design with doctor profile and treatment sections", 1137),
 "flight-search": ("TRAVEL", "Flight search and booking landing page design", 480),
 "sustainability-nonprofit": ("NONPROFIT", "Sustainability and green nonprofit website design", 1137),
 "electric-car-brand": ("AUTOMOTIVE", "Electric car brand website design with a dark full-screen hero", 1075),
 "architecture-interiors": ("ARCHITECTURE", "Architecture and interior design studio website design", 427),
 "home-construction": ("CONSTRUCTION", "Modern home construction company website design", 738),
 "real-estate-glass": ("REAL ESTATE", "Real estate website design with a glass-style interface", 800),
 "flight-booking-app": ("TRAVEL APP", "Flight booking website and mobile screens design", 640),
}
ROWS = [
 ("l", "62s", ["travel-adventure", "freight-logistics", "wellness-coaching", "ev-showroom", "holiday-home-booking", "startup-consulting"]),
 ("r", "74s", ["luxury-real-estate", "tech-startup", "dental-clinic", "flight-search", "sustainability-nonprofit"]),
 ("l", "56s", ["electric-car-brand", "architecture-interiors", "home-construction", "real-estate-glass", "flight-booking-app"]),
]

def card(n, hidden):
    tag, alt, h = D[n]
    ah = ' aria-hidden="true"' if hidden else ''
    a = '' if hidden else alt
    return (f'<figure class="dg-card"{ah}><div class="dg-bar"><b></b><b></b><b></b><span>{tag}</span></div>'
            f'<div class="dg-shot"><img loading="lazy" decoding="async" width="640" height="{h}" sizes="(max-width: 640px) 210px, 300px" '
            f'srcset="{IMG.format(n=n, w=360)} 360w, {IMG.format(n=n, w=640)} 640w" src="{IMG.format(n=n, w=360)}" alt="{a}"></div></figure>')

def gallery(light, heading):
    rows = []
    for d, t, names in ROWS:
        first = "".join(card(n, False) for n in names) + "".join(card(n, True) for n in names)
        second = "".join(card(n, True) for n in names) * 2
        rows.append(f'<div class="dg-row dg-row--{d}"><div class="dg-track" style="--t: {t}"><div class="dg-set">{first}</div>'
                    f'<div class="dg-set" aria-hidden="true">{second}</div></div></div>')
    mod = "dg--light" if light else "dg--bleed"
    return ('<!-- dg:start -->'
            f'<section class="dg {mod}" aria-labelledby="dg-title"><div class="dg-head"><div>'
            '<span class="dg-kicker"><i></i>WEBSITE DESIGN</span>'
            f'<{heading} class="dg-title" id="dg-title">Website design styles <span>we build</span></{heading}></div>'
            '<p class="dg-sub">Landing pages and full websites for real estate, travel, automotive, healthcare, wellness, logistics and startups. Hover a design to scroll through the page.</p></div>'
            '<div class="dg-view"><div class="dg-glow"></div><div class="dg-stage">' + "".join(rows) + '</div></div></section>'
            '<!-- dg:end -->')

# page: regex of the h2 text after which the gallery goes (it is placed before the next <h2)
PAGES = {
 "digital-marketing-agency-australia.html": r"Industries we",
 "digital-marketing-agency-canada.html": r"Industries we",
 "digital-marketing-agency-dubai.html": r"Industries we",
 "digital-marketing-agency-philippines.html": r"Industries we",
 "digital-marketing-agency-saudi-arabia.html": r"Industries we",
 "digital-marketing-agency-south-africa.html": r"Industries we",
 "digital-marketing-agency-usa.html": r"Industries we",
 "digital-marketing-agency-bangalore.html": r"Website designing company for",
 "digital-marketing-agency-gurugram.html": r"Website designing company for",
 "digital-marketing-agency-dublin.html": r"How we help Dublin",
 "digital-marketing-agency-india.html": r"Services for businesses in India",
 "digital-marketing-agency-noida.html": r"Services for Noida",
 "web-development-company-canada.html": r"Websites built for",
 "web-development-company-dubai.html": r"Websites built for",
 "web-development-company-dublin.html": r"Websites built for",
 "web-development-company-saudi-arabia.html": r"Websites built for",
 "website-designing-company-noida.html": r"Websites designed for",
 "services/website-development.html": r"What we build",
}
MARK = re.compile(r"(?:</article>)?<!-- dg:start -->.*?<!-- dg:end -->(?:<article class=\"prose\">)?", re.S)

def css_link():
    with open(os.path.join(ROOT, "assets/design-gallery.css"), "rb") as f:
        v = hashlib.md5(f.read()).hexdigest()[:8]
    return f'<link rel="stylesheet" href="/assets/design-gallery.css?v={v}">'

def add_css(html, link):
    html = re.sub(r'<link rel="stylesheet" href="/assets/design-gallery\.css[^"]*">', link, html)
    if link not in html:
        html = html.replace("</head>", link + "\n</head>", 1)
    return html

def do_market(path, anchor, link):
    p = os.path.join(ROOT, path); html = open(p, encoding="utf-8").read()
    html = MARK.sub("", html)
    m = re.search(r"<h2[^>]*>[^<]*" + anchor, html)
    if not m: sys.exit(f"anchor not found in {path}")
    nxt = html.find("<h2", m.end())
    art_end = html.find("</article>", m.end())
    if nxt < 0 or (0 <= art_end < nxt): sys.exit(f"no next h2 inside the article in {path}")
    block = "</article>" + gallery(False, "h2") + '<article class="prose">'
    html = html[:nxt] + block + html[nxt:]
    open(p, "w", encoding="utf-8").write(add_css(html, link))

def do_home(link):
    p = os.path.join(ROOT, "index.html"); html = open(p, encoding="utf-8").read()
    html = MARK.sub("", html)
    out, pos, n = [], 0, 0
    for m in re.finditer(r'<section id="web-dev"', html):
        end = html.find("</section>", m.end())
        out.append(html[pos:end]); out.append(gallery(True, "h3")); pos = end; n += 1
    out.append(html[pos:]); html = "".join(out)
    if n != 2: sys.exit(f"expected 2 web-dev sections in index.html, found {n}")
    open(p, "w", encoding="utf-8").write(add_css(html, link))

if __name__ == "__main__":
    link = css_link()
    do_home(link)
    for path, anchor in PAGES.items():
        do_market(path, anchor, link)
    print("gallery written to index.html and", len(PAGES), "pages")
