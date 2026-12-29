import React, { useState, useEffect } from "react";
import {
  Layers,
  Eye,
  EyeOff,
  Cloud,
  CloudOff,
  LogOut,
  RefreshCw,
  LockKeyhole,
} from "lucide-react";
import {
  request,
  activate,
  online,
  revision,
  legacy,
  get,
  persist,
} from "./cloud.js";
import "./login.css";
function exportLocal() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob([JSON.stringify({ format: "friends-v1", ...legacy() })], {
      type: "application/json",
    }),
  );
  a.download = "Friends-private-backup.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export default function Login({ children }) {
  const [visible, toggle] = useState(false);
  const [site, privateSite] = useState(false);
  const [mode, set] = useState("loading"),
    [err, say] = useState(""),
    [busy, lock] = useState(false),
    [pending, mark] = useState(false),
    [box, show] = useState(null),
    [generation, renew] = useState(0);
  function close() {
    activate(null);
    toggle(false);
    set("login");
    mark(false);
    show(null);
    say("");
  }
  function preview(local) {
    const bills = get("bills", []),
      orders = get("orders", []);
    const unique = (source, target, key) =>
      source.filter((s) => !target.some((t) => t[key] === s[key]));
    const addBills = unique(local.bills, bills, "num"),
      addOrders = unique(local.orders, orders, "id");
    const skipped =
      local.bills.length +
      local.orders.length -
      addBills.length -
      addOrders.length;
    const shop =
      local.shop && typeof local.shop.name === "string"
        ? {
            name: local.shop.name,
            phone: String(local.shop.phone || ""),
            address: String(local.shop.address || ""),
          }
        : null;
    show({
      addBills,
      addOrders,
      skipped,
      shop: !get("shop", null) ? shop : null,
    });
  }
  async function load(body) {
    lock(true);
    say("");
    try {
      const s = await request(body);
      if (!["local", "login", "cloud"].includes(s.mode))
        throw Error("Unexpected server response.");
      privateSite(s.site === true);
      activate(s);
      set(s.mode);
      mark(false);
      show(null);
      renew((n) => n + 1);
      if (s.mode === "cloud" && s.version === 0) {
        const old = legacy();
        if (old.bills.length || old.orders.length || old.shop) preview(old);
      }
    } catch (e) {
      say(e.message);
      if (mode === "loading") set("error");
    } finally {
      lock(false);
    }
  }
  useEffect(() => {
    load();
    window.addEventListener("locked", close);
    return () => window.removeEventListener("locked", close);
  }, []);
  useEffect(() => {
    if (mode !== "cloud") return;
    let active = true;
    async function check() {
      if (document.hidden || !online()) return;
      try {
        const r = await request(null, true);
        if (active && online()) {
          if (r.version > revision()) {
            const idle =
              document.querySelector("main .biz,main .pay,main .workbook") &&
              !document.querySelector("main form,.syncOverlay") &&
              !document.querySelector("main input:focus,main select:focus") &&
              !document.querySelector("main input[type=search]")?.value;
            if (idle) await load();
            else mark(true);
          }
          say("");
        }
      } catch {
        if (active) say("Connection lost. Reconnect before saving.");
      }
    }
    const id = setInterval(check, 30000);
    window.addEventListener("focus", check);
    return () => {
      active = false;
      clearInterval(id);
      window.removeEventListener("focus", check);
    };
  }, [mode]);
  async function upload() {
    lock(true);
    try {
      const bills = [...get("bills", []), ...box.addBills].sort(
        (a, b) => +b.num.slice(4) - Number(a.num.slice(4)),
      );
      const orders = [...get("orders", []), ...box.addOrders].sort(
        (a, b) => +b.id.slice(4) - Number(a.id.slice(4)),
      );
      await persist({ bills, orders, ...(box.shop ? { shop: box.shop } : {}) });
      show(null);
      renew((n) => n + 1);
    } catch (e) {
      alert(e.message);
    } finally {
      lock(false);
    }
  }
  async function importFile(e) {
    const f = e.target.files[0];
    e.target.value = "";
    if (!f) return;
    try {
      const o = JSON.parse(await f.text());
      if (
        new Set(o.bills.map((d) => d.num)).size !== o.bills.length ||
        new Set(o.orders.map((d) => d.id)).size !== o.orders.length ||
        f.size > 3800000 ||
        o.format !== "friends-v1" ||
        !o.bills.every(
          (d) =>
            /^INV-\d+$/.test(d.num) &&
            Array.isArray(d.items) &&
            typeof d.phone === "string" &&
            typeof d.name === "string" &&
            Number.isFinite(d.total),
        ) ||
        !o.orders.every(
          (d) => /^ORD-\d+$/.test(d.id) && typeof d.work === "string",
        )
      )
        throw Error();
      preview(o);
    } catch {
      alert("Choose a valid Friends private backup.");
    }
  }
  if (mode !== "cloud" && mode !== "local")
    return (
      <main className="signin">
        <section>
          <strong>
            <i>
              <Layers />
            </i>
            Friends Billing
          </strong>
          {mode === "loading" ? (
            <p>Checking your account…</p>
          ) : mode === "error" ? (
            <button onClick={() => load()}>Retry connection</button>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                load({
                  action: "login",
                  email: e.target.elements.email.value,
                  password: e.target.elements.password.value,
                });
              }}
            >
              <h1>Owner sign in</h1>
              <p>Access your invoices, orders and payments.</p>
              <label>
                Email address
                <input
                  type="email"
                  name="email"
                  required
                  autoCapitalize="none"
                  autoCorrect="off"
                  autoComplete="username"
                  placeholder="you@example.com"
                />
              </label>
              <label htmlFor="owner-password">Password</label>
              <div className="pass">
                <input
                  id="owner-password"
                  autoComplete="current-password"
                  type={visible ? "text" : "password"}
                  name="password"
                  required
                />
                <button
                  className="reveal"
                  type="button"
                  aria-label={visible ? "Hide password" : "Show password"}
                  onClick={() => toggle(!visible)}
                >
                  {visible ? <EyeOff /> : <Eye />}
                </button>
              </div>
              <button className="primary" disabled={busy}>
                <LockKeyhole />
                {busy ? "Signing in…" : "Sign in"}
              </button>
            </form>
          )}
          {err && <p role="alert">{err}</p>}
          {mode === "error" && (
            <button onClick={exportLocal}>Back up browser records</button>
          )}
        </section>
      </main>
    );
  return (
    <>
      <div className="syncbar">
        <div className="wrap">
          {mode === "local" ? (
            <>
              <span>
                <CloudOff />
                Local · No cloud sync
              </span>
              <button onClick={exportLocal}>Backup data</button>
            </>
          ) : (
            <>
              <span>
                <Cloud />
                {pending ? "New records available" : "Cloud · Owner"}
              </span>
              <button onClick={() => load()} disabled={busy}>
                <RefreshCw />
                Refresh
              </button>
              <button onClick={() => preview(legacy())}>Import</button>
              {site ? (
                <a href="/signout-with-chatgpt?return_to=%2F" target="_top">
                  Sign out
                </a>
              ) : (
                <button
                  disabled={busy}
                  onClick={async () => {
                    try {
                      await request({ action: "logout" });
                      close();
                    } catch {
                      alert(
                        "Could not sign out. Connect to the internet and retry.",
                      );
                    }
                  }}
                >
                  <LogOut />
                  Sign out
                </button>
              )}
            </>
          )}
        </div>
      </div>
      {err && (
        <p className="wrap" role="alert">
          {err}
        </p>
      )}
      {pending && (
        <p className="wrap">
          Changes from another device. Refresh to load them. Unsaved form
          entries will be cleared.
        </p>
      )}
      {box && (
        <div className="syncOverlay">
          <section>
            <h2>Import into this shop</h2>
            <p>
              {box.addBills.length} new bills · {box.addOrders.length} new
              orders
            </p>
            {box.shop && <p>Include shop details</p>}
            <small>
              {box.skipped} existing IDs skipped. Matching IDs keep the cloud
              version, including balances. Browser originals stay on this
              device.
            </small>
            <label>
              Choose a Friends backup (.json)
              <input type="file" accept=".json" onChange={importFile} />
            </label>
            <div className="actions">
              <button disabled={busy} onClick={() => show(null)}>
                Close
              </button>
              <button
                className="primary"
                onClick={upload}
                disabled={
                  busy ||
                  (!box.addBills.length && !box.addOrders.length && !box.shop)
                }
              >
                Import to cloud
              </button>
            </div>
          </section>
        </div>
      )}
      <React.Fragment key={generation}>{children}</React.Fragment>
    </>
  );
}
