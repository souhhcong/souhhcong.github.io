// Builds the static blog from Markdown posts.
//
//   blog/posts/YYYY-MM-DD-slug.md  ->  blog/slug/index.html
//   all posts                      ->  blog/index.html, blog/feed.xml
//
// Each post starts with front matter:
//   ---
//   title: My post
//   description: One line shown in the list and in link previews.
//   draft: true        # optional; drafts are skipped
//   ---
//
// Run with: deno task blog

import { extract } from "jsr:@std/front-matter@1.0.9/yaml";
import { Marked } from "npm:marked@15.0.12";

const SITE = "https://souhhcong.github.io";
const AUTHOR = "souhhcong";
const BLOG_TITLE = "souhhcong · blog";
const ROOT = new URL("../", import.meta.url).pathname;
const POSTS_DIR = `${ROOT}blog/posts`;
const OUT_DIR = `${ROOT}blog`;

type Post = {
  slug: string;
  date: Date;
  title: string;
  description: string;
  html: string;
};

const marked = new Marked({ gfm: true });

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const isoDay = (d: Date) => d.toISOString().slice(0, 10);
const prettyDay = (d: Date) =>
  d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

async function loadPosts(): Promise<Post[]> {
  const posts: Post[] = [];
  for await (const entry of Deno.readDir(POSTS_DIR)) {
    if (!entry.isFile || !entry.name.endsWith(".md")) continue;
    const m = entry.name.match(/^(\d{4}-\d{2}-\d{2})-(.+)\.md$/);
    if (!m) {
      throw new Error(`Post file must be named YYYY-MM-DD-slug.md: ${entry.name}`);
    }
    const raw = await Deno.readTextFile(`${POSTS_DIR}/${entry.name}`);
    const { attrs, body } = extract<Record<string, unknown>>(raw);
    if (attrs.draft) continue;
    if (typeof attrs.title !== "string") {
      throw new Error(`Missing "title" in front matter: ${entry.name}`);
    }
    posts.push({
      slug: m[2],
      date: new Date(`${m[1]}T00:00:00Z`),
      title: attrs.title,
      description: typeof attrs.description === "string" ? attrs.description : "",
      html: await marked.parse(body),
    });
  }
  return posts.sort((a, b) => b.date.getTime() - a.date.getTime());
}

function page(opts: {
  title: string;
  description: string;
  path: string;
  depth: number;
  body: string;
  type?: "website" | "article";
}): string {
  const up = "../".repeat(opts.depth);
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${esc(opts.title)}</title>
    <meta name="description" content="${esc(opts.description)}" />
    <meta property="og:title" content="${esc(opts.title)}" />
    <meta property="og:description" content="${esc(opts.description)}" />
    <meta property="og:type" content="${opts.type ?? "website"}" />
    <meta property="og:url" content="${SITE}${opts.path}" />
    <link rel="canonical" href="${SITE}${opts.path}" />
    <link rel="alternate" type="application/rss+xml" title="${esc(BLOG_TITLE)}" href="${up}feed.xml" />
    <link rel="stylesheet" href="${up}style.css" />
  </head>
  <body>
    <header class="site">
      <a class="home" href="${up}../">souhhcong</a>
      <nav><a href="${up}">blog</a><a href="${up}../contact/">contact</a><a href="${up}feed.xml">rss</a></nav>
    </header>
    <main>
${opts.body}
    </main>
  </body>
</html>
`;
}

function indexPage(posts: Post[]): string {
  const items = posts.length
    ? posts.map((p) => `        <li>
          <a href="${p.slug}/">
            <time datetime="${isoDay(p.date)}">${prettyDay(p.date)}</time>
            <span class="t">${esc(p.title)}</span>
            ${p.description ? `<span class="d">${esc(p.description)}</span>` : ""}
          </a>
        </li>`).join("\n")
    : `        <li class="empty">No posts yet.</li>`;
  return page({
    title: BLOG_TITLE,
    description: `Writing by ${AUTHOR}.`,
    path: "/blog/",
    depth: 0,
    body: `      <h1>Blog</h1>
      <ol class="posts">
${items}
      </ol>`,
  });
}

function postPage(p: Post): string {
  return page({
    title: `${p.title} · ${AUTHOR}`,
    description: p.description,
    path: `/blog/${p.slug}/`,
    depth: 1,
    type: "article",
    body: `      <article>
        <header>
          <h1>${esc(p.title)}</h1>
          <time datetime="${isoDay(p.date)}">${prettyDay(p.date)}</time>
        </header>
        <div class="prose">
${p.html}
        </div>
      </article>
      <p class="back"><a href="../">← All posts</a></p>`,
  });
}

function feed(posts: Post[]): string {
  const items = posts.map((p) => `    <item>
      <title>${esc(p.title)}</title>
      <link>${SITE}/blog/${p.slug}/</link>
      <guid>${SITE}/blog/${p.slug}/</guid>
      <pubDate>${p.date.toUTCString()}</pubDate>
      <description>${esc(p.html)}</description>
    </item>`).join("\n");
  return `<?xml version="1.0" encoding="utf-8"?>
<rss version="2.0">
  <channel>
    <title>${esc(BLOG_TITLE)}</title>
    <link>${SITE}/blog/</link>
    <description>Writing by ${AUTHOR}.</description>
${items}
  </channel>
</rss>
`;
}

// Remove output folders of posts that no longer exist, keeping sources and assets.
const KEEP = new Set(["posts", "style.css", "index.html", "feed.xml"]);
const posts = await loadPosts();
const slugs = new Set(posts.map((p) => p.slug));
for await (const entry of Deno.readDir(OUT_DIR)) {
  if (entry.isDirectory && !KEEP.has(entry.name) && !slugs.has(entry.name)) {
    const generated = `${OUT_DIR}/${entry.name}/index.html`;
    try {
      const html = await Deno.readTextFile(generated);
      if (html.includes('rel="stylesheet" href="../style.css"')) {
        await Deno.remove(`${OUT_DIR}/${entry.name}`, { recursive: true });
      }
    } catch { /* not a generated post folder */ }
  }
}

for (const p of posts) {
  await Deno.mkdir(`${OUT_DIR}/${p.slug}`, { recursive: true });
  await Deno.writeTextFile(`${OUT_DIR}/${p.slug}/index.html`, postPage(p));
}
await Deno.writeTextFile(`${OUT_DIR}/index.html`, indexPage(posts));
await Deno.writeTextFile(`${OUT_DIR}/feed.xml`, feed(posts));
console.log(`Built ${posts.length} post(s).`);
