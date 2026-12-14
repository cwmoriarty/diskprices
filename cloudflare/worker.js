// Cloudflare Edge Worker fronting Firebase Hosting origin for https://diskprices.app
const ORIGIN = "https://diskprices-app.web.app";

export default {
  async fetch(request) {
    const url = new URL(request.url);

    // Canonical apex redirect: www.diskprices.app -> diskprices.app
    if (url.hostname === "www.diskprices.app") {
      url.hostname = "diskprices.app";
      return Response.redirect(url.toString(), 301);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method Not Allowed", {
        status: 405,
        headers: { Allow: "GET, HEAD" },
      });
    }

    const upstreamUrl = new URL(url.pathname + url.search, ORIGIN);
    const upstreamReq = new Request(upstreamUrl.toString(), {
      method: request.method,
      headers: {
        Accept: request.headers.get("Accept") || "*/*",
        "Accept-Encoding": request.headers.get("Accept-Encoding") || "gzip",
      },
    });

    const isHtml = url.pathname === "/" || url.pathname.endsWith(".html");

    try {
      const upstream = await fetch(upstreamReq, {
        cf: {
          cacheEverything: !isHtml,
          cacheTtlByStatus: isHtml ? { "200-299": 0 } : { "200-299": 300, 404: 60, "500-599": 0 },
        },
      });

      const headers = new Headers(upstream.headers);
      headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains; preload");
      headers.set("X-Content-Type-Options", "nosniff");
      headers.set("X-Frame-Options", "DENY");
      headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
      headers.delete("x-served-by");

      return new Response(upstream.body, {
        status: upstream.status,
        statusText: upstream.statusText,
        headers,
      });
    } catch (err) {
      console.error(JSON.stringify({ event: "upstream_error", path: url.pathname, error: String(err) }));
      return new Response("Origin temporarily unavailable", {
        status: 502,
        headers: { "Content-Type": "text/plain; charset=utf-8" },
      });
    }
  },
};
