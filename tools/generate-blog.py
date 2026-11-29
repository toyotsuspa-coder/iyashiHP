import html
import json
import re
from datetime import date
from pathlib import Path
ROOT = Path(__file__).resolve().parents[1]
POSTS_FILE = ROOT / "data" / "blog-posts.json"
TEMPLATE_FILE = ROOT / "templates" / "blog-article.html"
BASE_URL = "https://toyotsuspa-coder.github.io/iyashiHP/"
PREFERRED_PAGES = ["index.html", "about.html", "menu.html", "access.html", "reserve.html", "blog.html", "voice.html", "staff.html"]
EXCLUDED_PAGES = {"404.html"}
DRAFT_DIR = "drafts"  # 下書きHTMLの出力先(.gitignoreでデプロイ対象外)
SALON_ID = BASE_URL + "#salon"


def main_pages():
    """トップ階層の通常ページを自動検出する(blog-*.html は記事なので除外)。新規ページも自動でsitemapに入る。"""
    found = {p.name for p in ROOT.glob("*.html") if not p.name.startswith("blog-") and p.name not in EXCLUDED_PAGES}
    ordered = [name for name in PREFERRED_PAGES if name in found]
    ordered += sorted(found - set(ordered))
    return ["" if name == "index.html" else name for name in ordered]


def output_path(post):
    """公開記事はルート直下、下書きは drafts/ に出力する。"""
    name = post_url(post)
    if post.get("status") == "draft" and not post.get("sourceFile"):
        return ROOT / DRAFT_DIR / name
    return ROOT / name


def esc(value):
    return html.escape(str(value), quote=True)


def post_url(post):
    return post.get("sourceFile") or f"blog-{post['slug']}.html"


def load_posts():
    with POSTS_FILE.open(encoding="utf-8") as handle:
        posts = json.load(handle)
    return sorted((post for post in posts if post.get("status") == "published"), key=lambda post: post["datePublished"], reverse=True)


def load_all_posts():
    with POSTS_FILE.open(encoding="utf-8") as handle:
        return json.load(handle)


def render_sections(post):
    chunks = []
    for section in post.get("sections", []):
        chunks.append(f"<h2>{esc(section['heading'])}</h2>")
        for paragraph in section.get("paragraphs", []):
            safe_paragraph = esc(paragraph)
            safe_paragraph = safe_paragraph.replace("[[MENU_LINK]]", '<a href="menu.html">メニューページ</a>')
            safe_paragraph = safe_paragraph.replace("[[RESERVE_LINK]]", '<a href="reserve.html">予約ページ</a>')
            chunks.append(f"<p>{safe_paragraph}</p>")
    return "".join(chunks)


def render_key_points(post):
    points = post.get("keyPoints", [])
    if not points and post.get("conclusion"):
        points = [post["conclusion"]]
    return "".join(f"<li>{esc(point)}</li>" for point in points)


def render_faq(post):
    items = []
    for item in post.get("faq", []):
        items.append(f'<div class="faq-item"><h3>{esc(item["question"])}</h3><p>{esc(item["answer"])}</p></div>')
    return "".join(items)


def render_daily(post):
    items = post.get("dailyItems", [])
    if items:
        return "".join(f"<li>{esc(item)}</li>" for item in items)
    return f"<li>{esc(post.get('daily', ''))}</li>"


def render_related(post, by_id):
    items = []
    for related_id in post.get("relatedPosts", []):
        related = by_id.get(related_id)
        if related:
            items.append(f'<li><a href="{esc(post_url(related))}">{esc(related["title"])}</a></li>')
    return "".join(items)


def render_post(post, template, by_id):
    canonical = BASE_URL + post_url(post)
    jsonld = {
        "@context": "https://schema.org",
        "@type": "BlogPosting",
        "headline": post["title"],
        "description": post["description"],
        "datePublished": post["datePublished"],
        "dateModified": post["dateModified"],
        "author": {"@type": "Organization", "name": post["authorName"]},
        "publisher": {"@type": "Organization", "@id": SALON_ID, "name": "ドライヘッドスパ専門店 癒sis", "url": BASE_URL},
        "mainEntityOfPage": canonical,
        "url": canonical,
    }
    is_draft = post.get("status") == "draft"
    faq_items = post.get("faq", [])
    faq_schema = ""
    if faq_items:
        faq_ld = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {"@type": "Question", "name": item["question"], "acceptedAnswer": {"@type": "Answer", "text": item["answer"]}}
                for item in faq_items
            ],
        }
        faq_schema = '<script type="application/ld+json">' + json.dumps(faq_ld, ensure_ascii=False) + "</script>"
    head_extra = '<base href="../"><meta name="robots" content="noindex, nofollow">' if is_draft else ""
    replacements = {
        "headExtra": head_extra, "faqSchema": faq_schema,
        "title": esc(post["title"]), "description": esc(post["description"]), "canonical": canonical,
        "category": esc(post["category"]), "intro": esc(post["intro"]), "datePublished": esc(post["datePublished"]),
        "dateModified": esc(post["dateModified"]), "primaryIntent": esc(post["primaryIntent"]),
        "keyPoints": render_key_points(post), "sections": render_sections(post),
        "faq": render_faq(post),
        "perspective": esc(post.get("perspective", "癒sisでは、施術前にその日の過ごし方や気になる部位をうかがい、無理のないリラクゼーションの時間をご案内します。")),
        "daily": render_daily(post),
        "summary": esc(post.get("summary", "気になる状態に合わせて、休息と日常の過ごし方を見直すことから始めてみましょう。")),
        "authorName": esc(post["authorName"]), "related": render_related(post, by_id),
        "ctaHeading": esc(post.get("cta", {}).get("heading", "癒sisで休息の時間を作りませんか")),
        "ctaText": esc(post.get("cta", {}).get("text", "メニュー、予約方法、アクセスをご確認いただけます。")),
        "jsonld": json.dumps(jsonld, ensure_ascii=False),
    }
    for key, value in replacements.items():
        template = template.replace("{{ " + key + " }}", value)
    return template


def render_card(post, index, delay=None):
    if delay is None:
        delay = f"{0.08 + index * 0.1:.2f}"
    return f'''      <article class="post-card js-reveal" data-delay="{delay}">
        <a class="post-link" href="{esc(post_url(post))}">
          <div class="post-meta"><time datetime="{esc(post['datePublished'])}">{esc(post['datePublished'].replace('-', '.'))}</time><span>{esc(post['category'])}</span></div>
          <h2>{esc(post['title'])}</h2><p>{esc(post['excerpt'])}</p><span class="btn btn-small">続きを読む <span class="read-more-arrow">→</span></span>
        </a>
      </article>'''


def update_blog_index(posts):
    path = ROOT / "blog.html"
    text = path.read_text(encoding="utf-8")
    existing_delays = {
        href: delay
        for delay, href in re.findall(
            r'<article class="post-card js-reveal" data-delay="([^"]+)">\s*<a class="post-link" href="([^"]+)"',
            text,
        )
    }
    cards = "\n".join(
        render_card(post, index, existing_delays.get(post_url(post)))
        for index, post in enumerate(posts)
    )
    start_marker = "    <!-- BLOG_POSTS_START -->"
    end_marker = "    <!-- BLOG_POSTS_END -->"
    if start_marker in text and end_marker in text:
        start = text.index(start_marker) + len(start_marker)
        end = text.index(end_marker, start)
        text = text[:start] + "\n" + cards + "\n" + text[end:]
    else:
        start = text.index('<div class="post-list">')
        end = text.index("\n    </div>\n  </div>\n</section>", start) + len("\n    </div>")
        replacement = f'<div class="post-list">\n{start_marker}\n{cards}\n{end_marker}\n    </div>'
        text = text[:start] + replacement + text[end:]
    path.write_text(text, encoding="utf-8", newline="\n")


def update_sitemap(posts):
    entries = []  # (url, lastmod or None)
    latest_post = max((post["dateModified"] for post in posts), default=None)
    for page in main_pages():
        entries.append((BASE_URL + page, latest_post if page == "blog.html" else None))
    for post in posts:
        if (ROOT / post_url(post)).is_file():
            entries.append((BASE_URL + post_url(post), post["dateModified"]))
    seen = {}
    for url, lastmod in entries:
        seen.setdefault(url, lastmod)
    lines = ['<?xml version="1.0" encoding="UTF-8"?>', "", '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">']
    for url, lastmod in seen.items():
        lines.extend(["  <url>", f"    <loc>{esc(url)}</loc>"])
        if lastmod:
            lines.append(f"    <lastmod>{esc(lastmod)}</lastmod>")
        lines.append("  </url>")
    lines.extend(["</urlset>", ""])
    (ROOT / "sitemap.xml").write_text("\n".join(lines), encoding="utf-8", newline="\n")


def main():
    all_posts = load_all_posts()
    posts = sorted((post for post in all_posts if post.get("status") == "published"), key=lambda post: post["datePublished"], reverse=True)
    previews = [post for post in all_posts if post.get("status") == "draft"]
    by_id = {post["id"]: post for post in all_posts}
    template = TEMPLATE_FILE.read_text(encoding="utf-8")
    generated_count = 0
    for post in posts + previews:
        article_path = output_path(post)
        if not post.get("sourceFile") and not article_path.exists():
            article_path.parent.mkdir(exist_ok=True)
            article_path.write_text(render_post(post, template, by_id), encoding="utf-8", newline="\n")
            generated_count += 1
    update_blog_index(posts)
    update_sitemap(posts)
    print(f"Generated {generated_count} new article page(s); {len(posts)} published article(s) indexed.")


if __name__ == "__main__":
    main()