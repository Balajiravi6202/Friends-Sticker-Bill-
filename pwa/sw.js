// Only handle navigation to the app. Never cache sessions, API data or invoices.
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.mode !== "navigate" || req.method !== "GET" ||
      url.origin !== self.location.origin || url.pathname !== "/") return;
  event.respondWith(fetch(req).catch(() => new Response(
    `<!doctype html><html lang="en"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>Friends Billing · Offline</title>
    <style>body{margin:0;background:#edf3f5;color:#122438;display:grid;place-items:center;min-height:100dvh;font:16px/1.5 system-ui}main{margin:20px;max-width:360px;background:white;padding:26px;border-radius:18px}h1{font-size:24px;margin-bottom:0}a{display:inline-block;background:#122438;color:white;padding:10px 18px;border-radius:10px;text-decoration:none}</style>
    <main><b>Friends Billing</b><h1>You're offline</h1><p>Reconnect to the internet to open your bills and sync orders.</p><a href="/">Try again</a></main></html>`,
    {headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}}
  )));
});
