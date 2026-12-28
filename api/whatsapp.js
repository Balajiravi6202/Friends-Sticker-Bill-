import { timingSafeEqual } from "node:crypto";
export default async function handler(req, res) {
  const {
    WA_TOKEN,
    WA_PHONE_ID,
    WA_VERSION,
    WA_IMAGE_TEMPLATE,
    WA_LANGUAGE,
    BILLING_SEND_KEY,
  } = process.env;
  const ready = !!(
    WA_TOKEN &&
    /^\d+$/.test(WA_PHONE_ID || "") &&
    /^v\d+\.\d+$/.test(WA_VERSION || "") &&
    WA_IMAGE_TEMPLATE &&
    WA_LANGUAGE &&
    BILLING_SEND_KEY?.length >= 24
  );
  res.setHeader("Cache-Control", "no-store");
  const reply = (code, body) => res.status(code).json(body);
  if (req.method === "GET") return reply(200, { ready });
  if (!ready) return reply(503, { error: "WhatsApp is not configured" });
  if (req.method !== "POST") return reply(405, {});
  const a = Buffer.from(req.headers.authorization || ""),
    b = Buffer.from("Bearer " + BILLING_SEND_KEY);
  if (a.length !== b.length || !timingSafeEqual(a, b))
    return reply(401, { error: "Check the billing send key" });
  if (req.headers["x-action"] === "check") return reply(200, { ready: true });
  const to = req.headers["x-customer"];
  if (!/^91[6-9]\d{9}$/.test(to) || req.headers["x-consent"] !== "yes")
    return reply(400, { error: "Check phone and permission" });
  const file = req.body;
  if (
    !Buffer.isBuffer(file) ||
    file.length > 4000000 ||
    file.subarray(0, 8).toString("hex") !== "89504e470d0a1a0a"
  )
    return reply(400, { error: "Invalid or oversized PNG" });
  async function graph(path, body, headers = {}) {
    const response = await fetch(
      "https://graph.facebook.com/" +
        WA_VERSION +
        "/" +
        WA_PHONE_ID +
        "/" +
        path,
      {
        method: "POST",
        headers: { Authorization: "Bearer " + WA_TOKEN, ...headers },
        body,
        redirect: "error",
        signal: AbortSignal.timeout(15000),
      },
    );
    if (!response.ok) throw Error();
    return response.json();
  }
  try {
    const data = new FormData();
    data.append("messaging_product", "whatsapp");
    data.append("type", "image/png");
    data.append("file", new Blob([file], { type: "image/png" }), "invoice.png");
    const upload = await graph("media", data);
    if (!upload.id) throw Error();
    const template = {
      name: WA_IMAGE_TEMPLATE,
      language: { code: WA_LANGUAGE },
      components: [
        {
          type: "header",
          parameters: [{ type: "image", image: { id: upload.id } }],
        },
      ],
    };
    const message = await graph(
      "messages",
      JSON.stringify({
        messaging_product: "whatsapp",
        type: "template",
        to,
        template,
      }),
      { "Content-Type": "application/json" },
    );
    if (!message.messages?.[0]?.id) throw Error();
    return reply(200, { accepted: true });
  } catch {
    return reply(502, {
      error: "WhatsApp acceptance unconfirmed. Check before resending.",
    });
  }
}
