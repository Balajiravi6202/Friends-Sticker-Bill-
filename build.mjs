import { build } from "esbuild";
import fs from "node:fs";
fs.rmSync("dist", { recursive: true, force: true });
fs.mkdirSync("dist/server", { recursive: true });
const assets = { "/": fs.readFileSync("index.html", "utf8") };
for (const name of fs.readdirSync("pwa")) {
  assets["/" + name] = fs.readFileSync("pwa/" + name, name.endsWith(".png") ? "base64" : "utf8");
}
for (let f of (
  await build({
    entryPoints: ["App.jsx"],
    outfile: "app.js",
    minify: true,
    bundle: true,
    write: false,
  })
).outputFiles)
  assets["/" + f.path.split("/").pop()] = f.text;
fs.writeFileSync(
  "dist/server/index.js",
  "const assets=" +
    JSON.stringify(assets) +
    ";\n" +
    fs.readFileSync("worker.js", "utf8"),
);
if (fs.existsSync(".openai/hosting.json"))
  fs.cpSync(".openai/hosting.json", "dist/.openai/hosting.json");
