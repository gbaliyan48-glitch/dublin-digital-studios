#!/usr/bin/env python3
"""Publish scheduled blog posts whose date has arrived (India time).

Moves _scheduled/posts/<slug>.html to blog/<slug>.html for every manifest entry
dated today or earlier, and adds the post to blog.html, blog/rss.xml,
sitemap.xml and llms.txt (and to latest-ai-news.html when its kicker is "AI News"). Safe to run many times: posts already in blog/ are
skipped. Run from the repository root. Prints the published slugs.
"""
import datetime, email.utils, html, json, os, re, shutil, sys

BASE = "https://www.dublindigitalstudios.com"
IST = datetime.timezone(datetime.timedelta(hours=5, minutes=30))


def esc(s):
    return html.escape(s, quote=True)


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def write(p, s):
    with open(p, "w", encoding="utf-8") as f:
        f.write(s)


def insert_once(text, anchor, addition, label):
    if addition.strip() in text:
        return text
    i = text.find(anchor)
    if i < 0:
        sys.exit(f"anchor for {label} not found")
    i += len(anchor)
    return text[:i] + addition + text[i:]


GTM = (
    '<!-- Google Tag Manager -->\n'
    '<script async src="https://www.googletagmanager.com/gtm.js?id=GTM-NR2MWSBD"></script>\n'
    '<script>\n'
    '  window.dataLayer = window.dataLayer || [];\n'
    '  function gtag(){dataLayer.push(arguments);}\n'
    "  gtag('js', new Date());\n"
    '</script>\n'
    '<!-- End Google Tag Manager -->\n'
)


def add_gtm(path):
    """Make sure the post carries the Google Tag Manager tag right after <head>."""
    page = read(path)
    if "GTM-NR2MWSBD" in page:
        return
    m = re.search(r"<head(\s[^>]*)?>\n?", page, re.I)
    if m:
        cut = m.end()
        lead = "" if page[cut - 1] == "\n" else "\n"
        write(path, page[:cut] + lead + GTM + page[cut:])


AI_NEWS = "latest-ai-news.html"


def rebuild_ai_news_list():
    """Rebuild the page's ItemList schema from its cards, newest first, with each post's name and dates."""
    page = read(AI_NEWS)
    cards = re.findall(r'<a class="card" href="/blog/([^"]+)">.*?<time datetime="([0-9-]+)">.*?<h2>(.*?)</h2>',
                       page.split("<!-- ai-news:cards -->", 1)[1], re.S)
    items = []
    for n, (slug, date, title) in enumerate(cards, 1):
        url = f"{BASE}/blog/{slug}"
        modified = date
        if os.path.exists(f"blog/{slug}.html"):
            mm = re.search(r'"dateModified": "([0-9-]+)"', read(f"blog/{slug}.html"))
            if mm:
                modified = mm.group(1)
        items.append({"@type": "ListItem", "position": n, "url": url,
                      "item": {"@type": "BlogPosting", "@id": f"{url}#article", "url": url,
                               "headline": html.unescape(title), "datePublished": date, "dateModified": modified}})
    m = re.search(r'<script type="application/ld\+json">(.*?)</script>', page, re.S)
    graph = json.loads(m.group(1))
    for node in graph["@graph"]:
        if node.get("@type") == "CollectionPage":
            node["mainEntity"]["itemListElement"] = items
            node["mainEntity"]["numberOfItems"] = len(items)
            node["mainEntity"]["itemListOrder"] = "https://schema.org/ItemListOrderDescending"
            if cards:
                node["dateModified"] = max(c[1] for c in cards)
    write(AI_NEWS, page[:m.start(1)] + json.dumps(graph, indent=1, ensure_ascii=False) + page[m.end(1):])
    import ai_news  # author, company groups, post links, AI news sitemap, homepage and SEO page lists
    ai_news.refresh_all()


def add_to_ai_news(m):
    """Posts with the kicker "AI News" also go on the Latest AI news page, newest first."""
    if m.get("kicker") != "AI News" or not os.path.exists(AI_NEWS):
        return
    slug = m["slug"]
    page = read(AI_NEWS)
    card = (f'<a class="card" href="/blog/{slug}"><img class="card-img" src="/assets/img/{m["image"]}" '
            f'alt="" loading="lazy" width="640" height="360"><span class="tag">AI News · '
            f'<time datetime="{m["date"]}">{datetime.date.fromisoformat(m["date"]).strftime("%-d %b %Y")}</time> · By Gaurav Singh Baliyan</span>'
            f'<h2>{esc(m["title"])}</h2><p>{esc(m["lead"])}</p></a>')
    if f'href="/blog/{slug}"' not in page:
        page = insert_once(page, "<!-- ai-news:cards -->", card, "ai news cards")
    write(AI_NEWS, page)
    rebuild_ai_news_list()
    page = read(AI_NEWS)
    sm = read("sitemap.xml")
    sm = re.sub(r"(<loc>https://www\.dublindigitalstudios\.com/latest-ai-news</loc><lastmod>)[0-9-]+", r"\g<1>" + m["date"], sm)
    write("sitemap.xml", sm)


def publish(m):
    slug, url = m["slug"], f"{BASE}/blog/{m['slug']}"
    shutil.move(f"_scheduled/posts/{slug}.html", f"blog/{slug}.html")
    add_gtm(f"blog/{slug}.html")

    blog = read("blog.html")
    card = (f'<a class="card" href="/blog/{slug}"><img class="card-img" src="/assets/img/{m["image"]}" '
            f'alt="" loading="lazy" width="640" height="360"><span class="tag">{esc(m["kicker"])}</span>'
            f'<h2>{esc(m["title"])}</h2><p>{esc(m["lead"])}</p></a>')
    blog = insert_once(blog, '<div class="content"><div class="wrap"><div class="grid">', card, "blog grid")
    blog = insert_once(blog, '"blogPost": [',
                       f'\n    {{\n     "@id": "{url}#article"\n    }},', "blogPost")
    write("blog.html", blog)

    d = datetime.datetime.fromisoformat(m["date"]).replace(hour=0, minute=5, tzinfo=IST)
    item = (f'<item><title>{esc(m["title"])}</title><link>{url}</link><guid>{url}</guid>'
            f'<pubDate>{email.utils.format_datetime(d)}</pubDate><description>{esc(m["description"])}</description></item>\n')
    rss = read("blog/rss.xml")
    rss = insert_once(rss, 'rel="self" type="application/rss+xml"/>\n', item, "rss")
    write("blog/rss.xml", rss)

    sm = read("sitemap.xml")
    sm = re.sub(r"(<loc>https://www\.dublindigitalstudios\.com/blog</loc><lastmod>)[0-9-]+", r"\g<1>" + m["date"], sm)
    sm = insert_once(sm, f"<loc>{BASE}/blog</loc><lastmod>{m['date']}</lastmod><priority>0.8</priority></url>",
                     f"<url><loc>{url}</loc><lastmod>{m['date']}</lastmod><priority>0.7</priority></url>", "sitemap")
    write("sitemap.xml", sm)

    llms = read("llms.txt")
    llms = insert_once(llms, "## Blog\n\n", f"- [{m['title']}]({url}): {m['description']}\n", "llms")
    write("llms.txt", llms)

    add_to_ai_news(m)


def main():
    today = datetime.datetime.now(IST).date().isoformat()
    if len(sys.argv) > 1:
        today = sys.argv[1]
    manifest = json.loads(read("_scheduled/manifest.json"))
    due = [m for m in manifest if m["date"] <= today
           and os.path.exists(f"_scheduled/posts/{m['slug']}.html")
           and not os.path.exists(f"blog/{m['slug']}.html")]
    for m in due:
        publish(m)
        print(m["slug"])
    import ai_news
    ai_news.update_footer_year()  # the footer year moves on by itself each January


if __name__ == "__main__":
    main()
