import useEncryption from "./components/useEncryption.js";
import SessionGuard from "./components/SessionGuard.jsx";
import { BillingAccount } from "./components/Header.jsx";
import { downloadBlob } from "./shared/downloads.js";
import InstallApp from "./InstallApp.jsx";
import React, { useState, useEffect } from "react";
import { Mail, Eye, EyeOff, LockKeyhole, ArrowRight, LoaderCircle } from "lucide-react";
import {
  request,
  activate,
  online,
  revision,
  legacy,
  get,
  persist,
} from "./cloud.js";
import { planImport, combine, migrate } from "./migration.js";
import "./login.css";
function exportLocal() {
  downloadBlob(
    new Blob([JSON.stringify({ format: "friends-v1", ...legacy() })], {
      type: "application/json",
    }),
    "Friends-private-backup.json",
  );
}
function OpeningScreen() {
  return (
    <main className="billingSplash">
      <div role="status" aria-label="Opening Friends Billing">
        <svg viewBox="0 0 160 160" aria-hidden="true">
          <defs>
            <linearGradient id="printerShell" x2="0" y2="1">
              <stop stopColor="#86f3d9" />
              <stop offset="1" stopColor="#23b6a4" />
            </linearGradient>
            <clipPath id="receiptSlot">
              <rect x="35" y="0" width="90" height="105" />
            </clipPath>
          </defs>
          <rect x="19" y="74" width="122" height="64" rx="19" fill="#08766f" />
          <rect x="19" y="68" width="122" height="64" rx="19" fill="url(#printerShell)" />
          <circle cx="123" cy="83" r="4" fill="#fff" />
          <rect x="32" y="98" width="96" height="12" rx="6" fill="#0c3543" />
          <g clipPath="url(#receiptSlot)">
            <g className="billingSlip">
              <path fill="white" d="M42 108V14l9 5 10-5 10 5 9-5 9 5 10-5 10 5 9-5v94z" />
              <image href="/icon.svg" x="51" y="28" width="28" height="28" />
              <path d="M87 36h20M87 46h13M54 66h52M54 76h32m12 0h8" stroke="#9ab2bf" strokeWidth="4" strokeLinecap="round" />
              <path d="M54 90h24m14 0h14" stroke="#008779" strokeWidth="5" strokeLinecap="round" />
            </g>
          </g>
        </svg>
        <div>Friends <span>Billing</span></div>
        <div className="billingTrack" aria-hidden="true" />
      </div>
    </main>
  );
}

export default function Login({ children }) {
  const [visible, toggle] = useState(false);
  const [site, privateSite] = useState(false);
  const [mode, set] = useState("loading"),
    [err, say] = useState(""),
    [busy, lock] = useState(false),
    [notice, notify] = useState(""),
    [pending, mark] = useState(false),
    [box, show] = useState(null),
    [generation, renew] = useState(0);
  const epoch = React.useRef(0);
  function close() {
    epoch.current++;
    lock(false);
    activate(null);
    toggle(false);
    notify("");
    set("login");
    mark(false);
    show(null);
    say("");
  }
  function preview(local) {
    show(
      planImport(local, {
        bills: get("bills", []),
        orders: get("orders", []),
        shop: get("shop", null),
      }),
    );
  }
  async function load(body) {
    const attempt = epoch.current;
    lock(true);
    say("");
    try {
      const result = await migrate(await request(body), legacy, request);
      if (attempt !== epoch.current) return;
      const s = result.state;
      notify(result.notice || "");
      if (!["local", "login", "cloud"].includes(s.mode))
        throw Error("Unexpected server response.");
      privateSite(s.site === true);
      activate(s);
      set(s.mode);
      mark(false);
      show(null);
      renew((n) => n + 1);
      if (s.site && s.mode === "cloud" && s.version === 0) {
        const old = legacy();
        if (old.bills.length || old.orders.length || old.shop) preview(old);
      }
    } catch (e) {
      say(e.message);
      if (mode === "loading" || mode === "login") {
        if (e.status !== 401) set("error");
      }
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
            if (idle) return await load();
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
      await persist(
        combine({ bills: get("bills", []), orders: get("orders", []) }, box),
      );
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
  const encryption = useEncryption(mode === "cloud" && !site, generation);
  if (mode === "loading") return <OpeningScreen />;
  if (mode !== "cloud" && mode !== "local")
    return (
      <main className="signin">
        <section>
          <div className="ownerBanner">
            <div className="ownerBrand">
              <img src="/icon.svg" width="44" height="44" alt="" />
              <div>Friends <span>Billing</span></div>
            </div>
            <svg className="ownerArt" viewBox="0 0 130 130" aria-hidden="true">
              <g transform="rotate(12 65 65)">
                <rect x="32" y="25" width="70" height="95" rx="9" fill="#032338" opacity=".32"/>
                <path d="M29 117V28q0-9 9-9h52q9 0 9 9v89l-7-5-7 5-7-5-7 5-7-5-7 5-7-5-7 5-7-5Z" fill="#f5fffd"/>
                <path d="M42 35h24" stroke="#087b70" strokeWidth="6" strokeLinecap="round"/>
                <path d="M42 50h44M42 61h24m13 0h7M42 72h18m19 0h7" stroke="#acccc9" strokeWidth="4" strokeLinecap="round"/>
                <path d="M40 83h48" stroke="#69b6ae" strokeWidth="2" strokeDasharray="4 3"/>
                <path d="M42 96h22" stroke="#18394b" strokeWidth="5" strokeLinecap="round"/>
              </g>
              <circle cx="91" cy="93" r="22" fill="#ff6546" stroke="#fff" strokeWidth="3"/>
              <path d="m81 93 7 7 13-15" fill="none" stroke="white" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/>
              <path d="M17 48v14m-7-7h14M106 10v12m-6-6h12" stroke="#9bfce6" strokeWidth="3" strokeLinecap="round"/>
            </svg>
          </div>
          <div className="ownerContent">
            {mode === "error" ? (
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
                <p>Access your bills, orders and sales.</p>
                <label htmlFor="owner-email">Email address</label>
                <div className="ownerField">
                  <Mail aria-hidden="true" />
                  <input
                    id="owner-email"
                    type="email"
                    name="email"
                    required
                    autoCapitalize="none"
                    autoCorrect="off"
                    autoComplete="username"
                    placeholder="you@example.com"
                  />
                </div>
                <label htmlFor="owner-password">Password</label>
                <div className="pass ownerField">
                  <LockKeyhole aria-hidden="true" />
                  <input
                    id="owner-password"
                    placeholder="Enter your password"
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
                  {busy ? "Signing in…" : "Sign in"}
                  {busy ? <LoaderCircle aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
                </button>
              </form>
            )}
            {err && <p role="alert">{err}</p>}
            {mode === "error" && (
              <button onClick={exportLocal}>Back up browser records</button>
            )}
            {mode === "login" && <InstallApp />}
          </div>
        </section>
      </main>
    );
  return (
    <>
      {err && (
        <p className="wrap" role="alert">
          {err}
        </p>
      )}
      {notice && (
        <p className="wrap" role="status">
          {notice}{" "}
          <button onClick={exportLocal}>Back up browser records</button>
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
      {mode === "cloud" && !site && <SessionGuard />}
      <BillingAccount.Provider
        key={generation}
        value={{
          encryption,
          local: mode === "local",
          pending,
          busy,
          site,
          backup: exportLocal,
          refresh: () => load(),
          importData: () => preview(legacy()),
          signOut: async () => {
            try {
              await request({ action: "logout" });
              close();
              if (typeof BroadcastChannel === "function") {
                const channel = new BroadcastChannel("friends-account");
                channel.postMessage("logout");
                channel.close();
              }
            } catch {
              alert("Could not sign out. Connect to the internet and retry.");
            }
          },
        }}
      >
        {children}
      </BillingAccount.Provider>
    </>
  );
}
