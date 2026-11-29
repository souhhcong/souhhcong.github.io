---
title: Hello, world
description: The first post on this blog.
---

This is the first post. Replace it with your own writing.

## Writing a new post

1. Add a file to `blog/posts/` named `YYYY-MM-DD-your-slug.md`.
2. Start it with a `title` and an optional `description` in front matter.
3. Run `deno task blog`, then commit and push.

Posts are plain Markdown, so **bold**, *italics*, [links](https://souhhcong.github.io/), lists, tables, quotes and code all work:

```js
console.log("hello");
```

> Add `draft: true` to a post's front matter to keep it off the site.
