import React, { useState, useEffect } from "react";
import { phone, paint } from "./BillImage.jsx";
import { archive, excel, downloadExcel } from "./excel.js";
export function useActions(money, line) {
  const [available, configure] = useState(false),
    [key, unlock] = useState(""),
    [log, update] = useState({}),
    [busy, lock] = useState(false);
  const [auto, setAuto] = useState(
    () => localStorage.getItem("excelAuto") === "yes",
  );
  useEffect(() => {
    fetch("/api/whatsapp")
      .then((r) => (r.ok ? r.json() : {}))
      .then((r) => configure(!!r.ready))
      .catch(() => {});
  }, []);
  async function connect() {
    const input = document.getElementById("sendKey");
    const value = input.value;
    input.value = "";
    try {
      const r = await fetch("/api/whatsapp", {
        method: "POST",
        headers: { Authorization: "Bearer " + value, "X-Action": "check" },
      });
      if (r.ok && (await r.json()).ready) {
        unlock(value);
        return;
      }
    } catch {}
    alert("Could not unlock. Check the send key and server configuration.");
  }
  const settings = (
    <>
      <strong>Excel · automatic saving</strong>
      <small>
        All saved bills are included in a single workbook on this browser.
        Download a copy from History before clearing site data.
      </small>
      <label className="opt">
        <input
          type="checkbox"
          checked={auto}
          onChange={(e) => {
            setAuto(e.target.checked);
            localStorage.setItem("excelAuto", e.target.checked ? "yes" : "no");
          }}
        />
        Also download an updated Excel copy after each bill
      </label>
      <hr />
      <strong>
        WhatsApp ·{" "}
        {key ? "Auto-send unlocked" : available ? "Locked" : "Manual sharing"}
      </strong>
      {!available ? (
        <small>
          Direct sending requires Meta Cloud API, an approved image template and
          Vercel server settings. You can still share the PNG manually.
        </small>
      ) : key ? (
        <button type="button" onClick={() => unlock("")}>
          Lock auto-send
        </button>
      ) : (
        <>
          <small>
            Unlock for this tab until refresh. Only send to customers who
            agreed.
          </small>
          <input
            id="sendKey"
            type="password"
            autoComplete="off"
            placeholder="Shop send key"
          />
          <button type="button" onClick={connect}>
            Unlock auto-send
          </button>
        </>
      )}
    </>
  );
  function option(b, change) {
    if (!key) return null;
    return (
      <label className="opt">
        <input
          type="checkbox"
          checked={!!b.consent}
          onChange={(e) => change({ consent: e.target.checked })}
        />
        Customer agreed · Send bill image on save to{" "}
        {phone(b.phone) ? "+" + phone(b.phone) : "their WhatsApp number"}
      </label>
    );
  }
  const validate = (b) => !key || !b.consent || !!phone(b.phone);
  async function saved(d, all) {
    const msg = (k, v) =>
      update((old) => ({ ...old, [d.num]: { ...old[d.num], [k]: v } }));
    msg("excel", "Saving Excel…");
    try {
      const blob = excel(all, line);
      const writing = archive(blob);
      if (auto) downloadExcel(blob);
      writing
        .then(() =>
          msg(
            "excel",
            "Excel updated in this browser · " + all.length + " bills",
          ),
        )
        .catch(() =>
          msg("excel", "Excel storage failed. Download it from History."),
        );
    } catch {
      msg("excel", "Could not save Excel. Export from History.");
    }
    if (!key || !d.consent) {
      msg("wa", "WhatsApp not sent · Share the image below.");
      return;
    }
    lock(true);
    let sent = 0;
    try {
      msg("wa", "Sending to +" + phone(d.phone) + " · Keep this tab open");
      await document.fonts.ready;
      const files = await Promise.all(paint(d, money, line));
      for (const file of files) {
        const response = await fetch("/api/whatsapp", {
          method: "POST",
          headers: {
            Authorization: "Bearer " + key,
            "X-Customer": phone(d.phone),
            "X-Consent": "yes",
            "Content-Type": "application/octet-stream",
          },
          body: file,
        });
        if (!response.ok || !(await response.json()).accepted) throw Error();
        sent++;
      }
      msg(
        "wa",
        "WhatsApp accepted " +
          sent +
          " image(s) for +" +
          phone(d.phone) +
          ". Delivery pending confirmation.",
      );
    } catch {
      msg(
        "wa",
        "WhatsApp acceptance unconfirmed · " +
          sent +
          " page(s) accepted. Check before resending.",
      );
    } finally {
      lock(false);
    }
  }
  function notice(d) {
    return (
      log[d.num] && (
        <div className="syncLog" role="status">
          {log[d.num].excel}
          <small>{log[d.num].wa}</small>
        </div>
      )
    );
  }
  return { settings, option, validate, saved, notice, busy, enabled: !!key };
}
