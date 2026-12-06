import type { APIRoute } from "astro";

export const prerender = true;

const robotsTxt = `
User-agent: *
Disallow: /_astro/
Disallow: /archive/?tag=
Disallow: /archive/?category=
Disallow: /archive/?uncategorized=

Sitemap: https://www.tasaed.top/sitemap-index.xml
Sitemap: https://www.tasaed.top/blog/sitemap-index.xml
`.trim();

export const GET: APIRoute = () => {
  return new Response(robotsTxt, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
    },
  });
};
