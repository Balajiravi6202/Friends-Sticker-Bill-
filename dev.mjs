import http from "node:http";
import worker from "./dist/server/index.js";
http
  .createServer(async (req, res) => {
    if (req.url.startsWith("/api/cloud")) {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ mode: "local" }));
      return;
    }
    const r = await worker.fetch(new Request("http://localhost" + req.url), {});
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  })
  .listen(
    Number(process.argv[process.argv.indexOf("--port") + 1]) ||
      process.env.PORT ||
      4173,
    "127.0.0.1",
  );
