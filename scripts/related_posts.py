#!/usr/bin/env python3
"""Rebuild the "Keep reading" block at the end of every published blog post.

Picks four related posts for each post by shared words in titles and tags, while
spreading links so every post gets links from other posts (not only from the
blog index). Reads the post list from blog.html. Safe to run many times; run
from the repository root after new posts are published.
"""
import collections, html, re

STOP = set("a an and are as at be best by can do does for from get guide how in is it its of on or our the their this to vs what when which who why with you your 2026 2027 business businesses small brands practical plan".split())
OUT, IN_CAP, IN_MIN = 4, 7, 2


def words(text):
    return {w for w in re.findall(r"[a-z0-9]+", html.unescape(text).lower()) if w not in STOP and len(w) > 2}


def main():
    blog = open("blog.html", encoding="utf-8").read()
    cards = re.findall(r'<a class="card" href="/blog/([a-z0-9-]+)">.*?<span class="tag">(.*?)</span><h2>(.*?)</h2><p>(.*?)</p></a>', blog, re.S)
    posts = {slug: dict(tag=tag, title=title, lead=lead, w=words(title) | words(tag) | words(slug.replace("-", " "))) for slug, tag, title, lead in cards}
    slugs = list(posts)
    sim = {}
    for a in slugs:
        for b in slugs:
            if a < b:
                A, B = posts[a]["w"], posts[b]["w"]
                s = len(A & B) / (len(A | B) or 1)
                if posts[a]["tag"] == posts[b]["tag"]:
                    s += 0.05
                sim[a, b] = sim[b, a] = s
    out, inn = collections.defaultdict(list), collections.Counter()
    for (a, b), s in sorted(sim.items(), key=lambda kv: -kv[1]):
        if s > 0 and len(out[a]) < OUT and inn[b] < IN_CAP and b not in out[a]:
            out[a].append(b); inn[b] += 1
    for b in slugs:  # every post gets at least IN_MIN links from other posts
        for a in sorted((x for x in slugs if x != b and b not in out[x]), key=lambda x: -sim[x, b]):
            if inn[b] >= IN_MIN:
                break
            if len(out[a]) <= OUT:
                out[a].append(b); inn[b] += 1
    for a in slugs:  # posts with few matches still get four links
        for b in sorted((x for x in slugs if x != a and x not in out[a]), key=lambda x: (inn[x], -sim[a, x])):
            if len(out[a]) >= OUT:
                break
            out[a].append(b); inn[b] += 1
    changed = 0
    for a in slugs:
        path = f"blog/{a}.html"
        try:
            page = open(path, encoding="utf-8").read()
        except FileNotFoundError:
            continue
        links = "".join(f'<a class="card" href="/blog/{b}"><span class="tag">{posts[b]["tag"]}</span><h3>{posts[b]["title"]}</h3><p>{posts[b]["lead"]}</p></a>' for b in out[a])
        block = f'<section class="related"><h2>Keep reading</h2><div class="grid">{links}</div></section>'
        new, n = re.subn(r'<section class="related">.*?</section>', lambda m: block, page, count=1, flags=re.S)
        if n and new != page:
            open(path, "w", encoding="utf-8").write(new); changed += 1
    print(f"related blocks updated: {changed}; posts with fewer than {IN_MIN} links from posts: {sum(inn[s] < IN_MIN for s in slugs)}")


if __name__ == "__main__":
    main()
