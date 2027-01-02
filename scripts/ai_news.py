#!/usr/bin/env python3
"""Keep the Latest AI news page and everything that lists its posts in step.

Run from the repository root after AI news posts are added (publish_scheduled.py
calls refresh_all() for you). Safe to run many times. It:
- adds the author to each card and groups the posts by company, with jump links
- gives each post a visible "Updated" date when it changed, FAQ questions as
  subheadings, its own share image (if assets/og/<slug>.png exists) and
  newer/older links to the next posts in the series
- writes sitemap-ai-news.xml and lists it in robots.txt
- shows the 3 newest posts on the homepage and on the SEO and AI search page
- keeps the footer year current
"""
import datetime, glob, html, json, os, re

BASE = "https://www.dublindigitalstudios.com"
PAGE = "latest-ai-news.html"
AUTHOR = "Gaurav Singh Baliyan"
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))
COMPANIES = ["Google", "OpenAI", "Meta", "Anthropic", "Adobe", "Cloudflare", "Canva", "Vercel", "xAI", "India"]
ALIASES = {"Google DeepMind": "Google", "MeitY": "India"}


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


def esc(s):
    return html.escape(s, quote=True)


def nice(d, fmt="%-d %B %Y"):
    return datetime.date.fromisoformat(d).strftime(fmt)


def between(text, name, content):
    """Replace what sits between <!-- name --> and <!-- /name --> (every copy)."""
    pat = re.compile(r"(<!-- %s -->).*?(<!-- /%s -->)" % (re.escape(name), re.escape(name)), re.S)
    return pat.sub(lambda m: m.group(1) + content + m.group(2), text)


def cards():
    page = read(PAGE).split("<!-- ai-news:cards -->", 1)[1]
    page = page.split("</div>", 1)[0]
    out = []
    for slug, date, title, lead in re.findall(
            r'<a class="card" href="/blog/([^"]+)">.*?<time datetime="([0-9-]+)">.*?<h2>(.*?)</h2><p>(.*?)</p></a>', page, re.S):
        if os.path.exists(f"blog/{slug}.html"):
            out.append(dict(slug=slug, date=date, title=html.unescape(title), lead=html.unescape(lead)))
    return out


def post_json(s):
    m = re.search(r'<script type="application/ld\+json">(.*?)</script>', s, re.S)
    return m, json.loads(m.group(1))


def company(slug):
    _, g = post_json(read(f"blog/{slug}.html"))
    post = next((n for n in g["@graph"] if n.get("@type") == "BlogPosting"), {})
    for a in post.get("about", []):
        name = ALIASES.get(a.get("name"), a.get("name"))
        if name in COMPANIES:
            return name
    return "More AI news"


def modified(slug):
    _, g = post_json(read(f"blog/{slug}.html"))
    post = next((n for n in g["@graph"] if n.get("@type") == "BlogPosting"), {})
    return post.get("datePublished"), post.get("dateModified")


def refresh_posts(items):
    for i, c in enumerate(items):
        path = f"blog/{c['slug']}.html"
        s = read(path)
        # FAQ questions as subheadings
        s = re.sub(r"<summary>(?!<h3)(.*?)</summary>",
                   r'<summary><h3 style="display:inline;font:inherit;margin:0;color:inherit">\1</h3></summary>', s)
        # visible Updated date
        pub, mod = modified(c["slug"])
        s = re.sub(r' · Updated <time datetime="[0-9-]+">[^<]*</time>', "", s)
        if pub and mod and mod > pub:
            s = re.sub(r'(<p class="meta">.*?<time datetime="%s">[^<]*</time>)' % re.escape(pub),
                       lambda m: m.group(1) + f' · Updated <time datetime="{mod}">{nice(mod)}</time>', s, count=1)
        # own share image
        og = f"assets/og/{c['slug']}.png"
        if os.path.exists(og):
            url = f"{BASE}/{og}"
            s = s.replace(f'content="{BASE}/assets/og-image.jpg"', f'content="{url}"')
            s = re.sub(r'<meta property="og:image:alt" content="Dublin Digital Studios[^"]*">',
                       f'<meta property="og:image:alt" content="{esc(c["title"])}">', s)
            m, g = post_json(s)
            for node in g["@graph"]:
                if node.get("@type") == "BlogPosting":
                    node["image"] = url
            s = s[:m.start(1)] + json.dumps(g, indent=1, ensure_ascii=False) + s[m.end(1):]
        # newer and older posts in the series
        newer = items[i - 1] if i > 0 else None
        older = items[i + 1] if i + 1 < len(items) else None
        links = []
        if newer:
            links.append(f'<a href="/blog/{newer["slug"]}" rel="prev"><span style="display:block;font-size:13px;color:#C8C6C5">Newer AI news</span>{esc(newer["title"])}</a>')
        if older:
            links.append(f'<a href="/blog/{older["slug"]}" rel="next" style="text-align:right;margin-left:auto"><span style="display:block;font-size:13px;color:#C8C6C5">Older AI news</span>{esc(older["title"])}</a>')
        nav = ('<nav class="post-nav" aria-label="More AI news" style="display:flex;gap:24px;justify-content:space-between;'
               'flex-wrap:wrap;margin:32px 0;padding-top:24px;border-top:1px solid #2a2a2a">' + "".join(links) + "</nav>")
        if "<!-- ai-news:nav -->" not in s:
            s = s.replace("</article>", "</article>\n<!-- ai-news:nav --><!-- /ai-news:nav -->", 1)
        s = between(s, "ai-news:nav", nav)
        write(path, s)


def refresh_page(items):
    s = read(PAGE)
    # author on every card
    s = re.sub(r'(<span class="tag">AI News · <time datetime="[0-9-]+">[^<]*</time>)(</span>)',
               r"\1 · By " + AUTHOR + r"\2", s)
    groups = {}
    for c in items:
        groups.setdefault(company(c["slug"]), []).append(c)
    order = [k for k in COMPANIES + ["More AI news"] if k in groups]
    ids = {k: "company-" + re.sub(r"[^a-z0-9]+", "-", k.lower()).strip("-") for k in order}
    jump = ('<nav class="ai-jump" aria-label="AI news by company" style="margin:0 0 24px;display:flex;flex-wrap:wrap;gap:8px 16px">'
            '<b style="color:#ffffff">By company:</b>' +
            "".join(f'<a href="#{ids[k]}">{esc(k)} ({len(groups[k])})</a>' for k in order) + "</nav>")
    secs = "".join(
        f'<section id="{ids[k]}" style="margin-top:32px"><h2>{esc(k)}</h2><ul>' +
        "".join(f'<li><a href="/blog/{c["slug"]}">{esc(c["title"])}</a> · <time datetime="{c["date"]}">{nice(c["date"], "%-d %b %Y")}</time></li>' for c in groups[k]) +
        "</ul></section>" for k in order)
    by = f'<div class="prose ai-by-company" style="margin-top:48px"><h2>AI news by company</h2>{secs}</div>'
    if "<!-- ai-news:jump -->" not in s:
        s = s.replace('<div class="grid" id="ai-news-list">', '<!-- ai-news:jump --><!-- /ai-news:jump --><div class="grid" id="ai-news-list">', 1)
        s = s.replace('<p style="margin-top:28px"><a href="/blog">Browse all guides',
                      '<!-- ai-news:by-company --><!-- /ai-news:by-company --><p style="margin-top:28px"><a href="/blog">Browse all guides', 1)
    s = between(s, "ai-news:jump", jump)
    s = between(s, "ai-news:by-company", by)
    if 'type="application/rss+xml"' not in s.split("</head>", 1)[0]:
        s = s.replace("</head>", '<link rel="alternate" type="application/rss+xml" title="Dublin Digital Studios Blog" href="/blog/rss.xml">\n</head>', 1)
    write(PAGE, s)


def refresh_sitemap(items):
    rows = []
    for c in items:
        pub, mod = modified(c["slug"])
        rows.append(f"<url><loc>{BASE}/blog/{c['slug']}</loc><lastmod>{mod or c['date']}</lastmod></url>")
    newest = max([c["date"] for c in items] or [datetime.date.today().isoformat()])
    xml = ('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
           f"<url><loc>{BASE}/latest-ai-news</loc><lastmod>{newest}</lastmod></url>\n" + "\n".join(rows) + "\n</urlset>\n")
    write("sitemap-ai-news.xml", xml)
    robots = read("robots.txt")
    line = f"Sitemap: {BASE}/sitemap-ai-news.xml"
    if line not in robots:
        write("robots.txt", robots.rstrip("\n") + "\n" + line + "\n")


def newest_list(items, n=3, color="#C8C6C5"):
    return "".join(
        f'<li style="margin:8px 0"><a href="/blog/{c["slug"]}">{esc(c["title"])}</a> <span style="color:{color}">· {nice(c["date"], "%-d %b %Y")}</span></li>'
        for c in items[:n])


def refresh_home(items):
    if not os.path.exists("index.html"):
        return
    s = read("index.html")
    cardz = "".join(
        f'<a href="/blog/{c["slug"]}" style="flex:1 1 280px;display:flex;flex-direction:column;gap:10px;padding:24px;border:1px solid #2a2a2a;'
        f'border-radius:16px;background:#161616;color:#ffffff;text-decoration:none">'
        f'<span style="font-family:\'Spline Sans Mono\',monospace;font-size:12px;color:#FFD600">AI NEWS · {nice(c["date"], "%-d %b %Y").upper()}</span>'
        f'<span style="font-family:\'Afacad Flux\',sans-serif;font-weight:700;font-size:22px;line-height:1.2">{esc(c["title"])}</span>'
        f'<span style="font-size:15px;line-height:22px;color:#C8C6C5">{esc(c["lead"])}</span></a>'
        for c in items[:3])
    block = ('<section class="sx" aria-labelledby="home-ai-news-title" style="background:#0B0B0B;color:#ffffff;padding:80px 0;border-top:1px solid #222222">'
             '<div style="max-width:1280px;margin:0 auto;padding:0 32px;box-sizing:border-box">'
             '<span style="font-family:\'Spline Sans Mono\',monospace;font-size:12px;letter-spacing:0.5px;color:#FFD600">LATEST AI NEWS</span>'
             '<h2 id="home-ai-news-title" style="margin:8px 0 24px;font-family:\'Afacad Flux\',sans-serif;font-weight:700;font-size:clamp(28px,3.4vw,44px);line-height:1.1">The AI news that matters for your business, explained</h2>'
             f'<div style="display:flex;flex-wrap:wrap;gap:24px">{cardz}</div>'
             '<p style="margin:24px 0 0"><a href="/latest-ai-news" style="color:#FFD600;font-weight:600">See all AI news</a></p></div></section>')
    if "<!-- ai-news:home -->" not in s:
        s = s.replace('<section class="sx" id="audit"', '<!-- ai-news:home --><!-- /ai-news:home -->\n<section class="sx" id="audit"')
    write("index.html", between(s, "ai-news:home", block))


def refresh_seo_page(items):
    p = "services/seo-ai-search.html"
    if not os.path.exists(p):
        return
    s = read(p)
    block = ('<h2>Latest AI search and AI news</h2><p>What changed recently, and what it means for your site:</p><ul>' +
             newest_list(items) + '</ul><p><a href="/latest-ai-news">All AI news, explained for businesses</a></p>')
    if "<!-- ai-news:seo -->" not in s:
        s = s.replace("</article><section class=\"faq\"", "<!-- ai-news:seo --><!-- /ai-news:seo --></article><section class=\"faq\"", 1)
    write(p, between(s, "ai-news:seo", block))


def update_footer_year():
    year = str(datetime.datetime.now(IST).year)
    for p in glob.glob("**/*.html", recursive=True):
        if p.startswith(("node_modules/", ".git/")):
            continue
        s = read(p)
        t = re.sub(r"&copy; 20[0-9]{2} Dublin Digital Studios", f"&copy; {year} Dublin Digital Studios", s)
        if t != s:
            write(p, t)


def refresh_all():
    items = cards()
    refresh_posts(items)
    refresh_page(items)
    refresh_sitemap(items)
    refresh_home(items)
    refresh_seo_page(items)


if __name__ == "__main__":
    refresh_all()
    update_footer_year()
