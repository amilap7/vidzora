
const SUPABASE_URL = "https://qcqdduvrhqipcuqhlrhs.supabase.co";
const SUPABASE_KEY = "sb_publishable_u2Cf_WlnX6jK6YuxNYuK9g_rYHpDo8o";

const SITE = "https://vidzora.linkshub.workers.dev";

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function description(movie) {
  const parts = [
    `${movie.title || "Movie"} පිළිබඳ සියලු විස්තර VIDZORA වෙතින් දැනගන්න.`,
    movie.category ? `කාණ්ඩය: ${movie.category}.` : "",
    movie.year ? `වසර: ${movie.year}.` : "",
    movie.genre ? `වර්ගය: ${movie.genre}.` : "",
    movie.description || ""
  ];

  return parts.filter(Boolean).join(" ").slice(0, 300);
}

async function getMovie(id) {
  const url = new URL("/rest/v1/movies", SUPABASE_URL);

  url.searchParams.set(
    "select",
    "id,title,description,poster,banner,category,year,genre"
  );

  url.searchParams.set("id", `eq.${id}`);
  url.searchParams.set("limit", "1");

  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${SUPABASE_KEY}`
    }
  });

  if (!response.ok) {
    throw new Error("Supabase movie request failed");
  }

  const movies = await response.json();

  return movies[0] || null;
}

function setTag(html, id, content) {
  const escaped = escapeHTML(content);

  const pattern = new RegExp(
    `(<[^>]+\\bid="${id}"[^>]*\\bcontent=")[^"]*(")`,
    "i"
  );

  return html.replace(pattern, (match, before, after) => {
    return before + escaped + after;
  });
}

function movieHTML(html, movie) {
  const title = `${movie.title || "Movie"} | VIDZORA`;

  const url =
    `${SITE}/movie.html?id=${encodeURIComponent(movie.id)}`;

  const image =
    movie.poster || movie.banner || `${SITE}/favicon.png`;

  const desc = description(movie);

  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    `<title>${escapeHTML(title)}</title>`
  );

  html = setTag(html, "metaDescription", desc);
  html = setTag(html, "ogTitle", title);
  html = setTag(html, "ogDescription", desc);
  html = setTag(html, "ogUrl", url);
  html = setTag(html, "ogImage", image);
  html = setTag(html, "twitterTitle", title);
  html = setTag(html, "twitterDescription", desc);
  html = setTag(html, "twitterImage", image);

  html = html.replace(
    /<link\b[^>]*id="canonicalUrl"[^>]*>/i,
    `<link rel="canonical" id="canonicalUrl" href="${escapeHTML(url)}">`
  );

  const schema = {
    "@context": "https://schema.org",
    "@type": "Movie",
    "name": movie.title || "Movie",
    "url": url,
    "description": movie.description || desc,
    "image": image,
    "publisher": {
      "@type": "Organization",
      "name": "VIDZORA",
      "url": SITE
    }
  };

  if (movie.genre) {
    schema.genre = String(movie.genre)
      .split(",")
      .map(x => x.trim());
  }

  if (movie.year) {
    schema.dateCreated = String(movie.year);
  }

  html = html.replace(
    /<script type="application\/ld\+json" id="movieStructuredData">[\s\S]*?<\/script>/i,
    `<script type="application/ld+json" id="movieStructuredData">${JSON.stringify(schema)}</script>`
  );

  return html;
}

async function sitemap() {
  const urls = [];

  let start = 0;
  const pageSize = 1000;

  while (true) {
    const api = new URL("/rest/v1/movies", SUPABASE_URL);

    api.searchParams.set("select", "id");
    api.searchParams.set("order", "id.asc");
    api.searchParams.set("limit", String(pageSize));
    api.searchParams.set("offset", String(start));

    const response = await fetch(api, {
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`
      }
    });

    if (!response.ok) {
      throw new Error("Sitemap movie request failed");
    }

    const movies = await response.json();

    for (const movie of movies) {
      const movieURL =
        `${SITE}/movie.html?id=${encodeURIComponent(movie.id)}`;

      urls.push(`
  <url>
    <loc>${escapeHTML(movieURL)}</loc>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
    }

    if (movies.length < pageSize) {
      break;
    }

    start += pageSize;
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>${SITE}/</loc>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
${urls.join("\n")}
</urlset>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405
      });
    }

    try {
      if (url.pathname === "/robots.txt") {
        return new Response(
          `User-agent: *
Allow: /
Sitemap: ${SITE}/sitemap.xml
`,
          {
            headers: {
              "Content-Type": "text/plain; charset=utf-8"
            }
          }
        );
      }

      if (url.pathname === "/sitemap.xml") {
        const xml = await sitemap();

        return new Response(
          request.method === "HEAD" ? null : xml,
          {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=300"
            }
          }
        );
      }

      if (
        url.pathname === "/movie.html" &&
        url.searchParams.has("id")
      ) {
        const movie = await getMovie(
          url.searchParams.get("id")
        );

        if (!movie) {
          return new Response("Movie not found", {
            status: 404,
            headers: {
              "Content-Type": "text/plain; charset=utf-8"
            }
          });
        }

        const assetResponse = await env.ASSETS.fetch(
          new Request(`${SITE}/movie.html`)
        );

        if (!assetResponse.ok) {
          return assetResponse;
        }

        const html = movieHTML(
          await assetResponse.text(),
          movie
        );

        return new Response(
          request.method === "HEAD" ? null : html,
          {
            status: 200,
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "public, max-age=60"
            }
          }
        );
      }

      return env.ASSETS.fetch(request);

    } catch (error) {
      console.error("VIDZORA SEO Worker error:", error);

      return new Response(
        "SEO service temporarily unavailable",
        {
          status: 503,
          headers: {
            "Content-Type": "text/plain; charset=utf-8"
          }
        }
      );
    }
  }
};
