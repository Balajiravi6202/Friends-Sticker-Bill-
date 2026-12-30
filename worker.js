const json = (body, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname;
    const ready = !!(
      env.WA_TOKEN &&
      env.WA_PHONE_ID &&
      env.WA_TEMPLATE &&
      env.WA_LANGUAGE &&
      env.WA_VERSION
    );
    if (path === "/api/status") return json({ ready });
    if (path === "/api/invoice") {
      if (!ready) return json({ error: "Not configured" }, 503);
      if (
        req.method !== "POST" ||
        req.headers.get("origin") !== url.origin ||
        req.headers.get("x-invoice") !== "1"
      )
        return json({}, 403);
      const to = url.searchParams.get("to"),
        id = url.searchParams.get("bill");
      if (
        !/^91[6-9]\d{9}$/.test(to) ||
        !/^INV-\d+$/.test(id) ||
        req.headers.get("content-type") !== "application/pdf"
      )
        return json({}, 400);
      const file = await req.blob();
      if (file.size > 10000000 || (await file.slice(0, 5).text()) !== "%PDF-")
        return json({}, 400);
      const api = async (endpoint, body, headers = {}) => {
        const response = await fetch(
          "https://graph.facebook.com/" +
            env.WA_VERSION +
            "/" +
            env.WA_PHONE_ID +
            "/" +
            endpoint,
          {
            method: "POST",
            headers: { Authorization: "Bearer " + env.WA_TOKEN, ...headers },
            body,
            redirect: "error",
          },
        );
        if (!response.ok) throw Error();
        return response.json();
      };
      try {
        const data = new FormData();
        data.append("messaging_product", "whatsapp");
        data.append("type", "application/pdf");
        data.append("file", file, id + ".pdf");
        const media = await api("media", data);
        if (!media.id) throw Error();
        const template = {
          name: env.WA_TEMPLATE,
          language: { code: env.WA_LANGUAGE },
          components: [
            {
              type: "header",
              parameters: [
                {
                  type: "document",
                  document: { id: media.id, filename: id + ".pdf" },
                },
              ],
            },
          ],
        };
        const out = await api(
          "messages",
          JSON.stringify({
            messaging_product: "whatsapp",
            to,
            type: "template",
            template,
          }),
          { "Content-Type": "application/json" },
        );
        if (!out.messages?.[0]?.id) throw Error();
        return json({ accepted: true });
      } catch {
        return json({ accepted: false }, 502);
      }
    }
    if (path.startsWith("/api/")) return json({ error: "Unknown endpoint" }, 404);
    if (!Object.hasOwn(assets, path))
      return new Response("Not found", { status: 404 });
    if (path.endsWith(".png"))
      return new Response(Uint8Array.from(atob(assets[path]), c => c.charCodeAt(0)), {
        headers: { "Content-Type": "image/png" },
      });
    if (path.endsWith(".webmanifest"))
      return new Response(assets[path], { headers: { "Content-Type": "application/manifest+json" } });
    if (path.endsWith(".svg"))
      return new Response(assets[path], { headers: { "Content-Type": "image/svg+xml" } });
    return new Response(assets[path], {
      headers: {
        "Content-Type":
          (path === "/"
            ? "text/html"
            : path.endsWith(".css")
              ? "text/css"
              : "application/javascript") + "; charset=utf-8",
        "Cache-Control": "no-cache",
      },
    });
  },
};
