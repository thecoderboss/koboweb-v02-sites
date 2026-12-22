const SB_URL = "https" + ":" + "/" + "/" + "hzcnqfzyehoctkviyfwf.supabase.co";
const SB_KEY = "sb_publishable_mEl59NFDbz1V7YS_kO_OTw_4PnkhrNT";
const MAIN_SITE = "https://koboweb-v02.thecoderboss.workers.dev";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const parts = url.pathname.replace(/^\/+|\/+$/g, "").split("/");
        // 1-Tap Kobo .txt Fanfic Export: /export/<slug>.txt
    if (parts[0] === "export" && parts[1]) {
      const ficSlug = parts[1].replace(/\.txt$/i, "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
      const ficApi = `${SB_URL}/rest/v1/story_turns?room_code=eq.${encodeURIComponent(ficSlug)}&order=id.asc&limit=250`;
      const ficRes = await fetch(ficApi, {
        headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }
      });
      if (!ficRes.ok) return new Response("Error exporting story.", { status: 502 });

      const turns = await ficRes.json();
      if (!turns || turns.length === 0) return new Response("Story not found.", { status: 404 });

      let meta = { title: ficSlug, team: "Co-Op Team" };
      const paras = [], seen = {}, authors = [];

      for (const r of turns) {
        if (r.turn_type === "meta") {
          try { meta = JSON.parse(r.paragraph); } catch (e) {}
        } else if (r.turn_type === "story") {
          paras.push(r.paragraph);
          if (!seen[r.author]) { seen[r.author] = 1; authors.push("@" + r.author); }
        }
      }

      const txt = `${meta.title.toUpperCase()}\nWritten by Team: ${meta.team}\nContributors: ${authors.join(", ")}\n========================================\n\n${paras.join("\n\n")}`;

      return new Response(txt, {
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Content-Disposition": `attachment; filename="${ficSlug}.txt"`
        }
      });
    }
    const slug = (parts[0] || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
    const pageName = parts[1] || "index.html";

    if (!slug) {
      return Response.redirect(MAIN_SITE + "/sites.html", 302);
    }

    const api = `${SB_URL}/rest/v1/user_pages?slug=eq.${encodeURIComponent(slug)}&select=slug,title,author,views,html_code`;
    const res = await fetch(api, {
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }
    });

    if (!res.ok) return new Response("Error loading user site.", { status: 502 });

    const rows = await res.json();
    if (!rows || rows.length === 0) {
      return new Response(`404 - User site '${slug}' not found on Koboweb - v02.`, {
        status: 404,
        headers: { "Content-Type": "text/plain; charset=utf-8" }
      });
    }

    const site = rows[0];

    // Increment views in background
    fetch(`${SB_URL}/rest/v1/user_pages?slug=eq.${encodeURIComponent(slug)}`, {
      method: "PATCH",
      headers: { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ views: (site.views || 0) + 1 })
    }).catch(() => {});

    let files = { "index.html": site.html_code || "" };
    if (site.html_code && site.html_code.trim().startsWith('{"__kobofiles":')) {
      try {
        const parsed = JSON.parse(site.html_code);
        if (parsed.files) files = parsed.files;
      } catch (e) {}
    }

    const key = (pageName.endsWith(".html") || pageName.endsWith(".css")) ? pageName : pageName + ".html";
    const content = files[key] || files["index.html"] || "";

    if (key.endsWith(".css")) {
      return new Response(content, { headers: { "Content-Type": "text/css; charset=utf-8" } });
    }

    const fixedHtml = content.replace(/href=["'](?!https?:\/\/|#|\/|mailto:)([^"']+)["']/gi, (m, target) => {
      const clean = target.replace(/\.html$/i, "");
      return `href="/${slug}/${clean}"`;
    });

    const sharedCss = files["style.css"] ? `<style>${files["style.css"]}</style>` : "";
    const topBar = `<div style="border-bottom:2px solid #000;padding:6px 10px;font-family:monospace;font-size:13px;background:#fff;color:#000;">`
      + `<a href="${MAIN_SITE}/sites.html" style="color:#000;font-weight:bold;">&lt; Koboweb - v02</a> | `
      + `<strong>${site.title || slug}</strong> by @${site.author || "ANON"} | `
      + `<a href="${MAIN_SITE}/maker.html?remix=${encodeURIComponent(slug)}" style="color:#000;font-weight:bold;">[Remix]</a>`
      + `</div>`;

    return new Response(topBar + sharedCss + fixedHtml, {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "X-Content-Type-Options": "nosniff"
      }
    });
  }
};
