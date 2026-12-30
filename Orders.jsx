import OrderForm from "./components/OrderForm.jsx";
import { nextId } from "./shared/ids.js";
import {
  link,
  filename,
  sheet,
  balance,
  writeFile,
  syncOrders,
} from "./domain/orderWorkbook.js";
import { get, put, ordersKey as storage } from "./cloud.js";
import React, { useEffect, useState } from "react";
import {
  Plus,
  Download,
  Pencil,
  Check,
  RotateCcw,
  FileSpreadsheet,
} from "lucide-react";
import { downloadExcel, archive } from "./excel.js";
import { linked } from "./ledger.js";
const read = () => get(storage, []);
export default function Orders({ today, money }) {
  const [orders, setOrders] = useState(read),
    [draft, set] = useState(null),
    [tab, filter] = useState("All"),
    [query, search] = useState(""),
    [notice, say] = useState(""),
    [connected, connect] = useState(""),
    [busy, lock] = useState(false);
  const tabs = ["All", "Pending", "Completed"];
  const matches = (o, t) =>
    t === "All" || (t === "Completed" ? !!o.done : !o.done);
  useEffect(() => {
    linked(undefined, link)
      .then((r) => connect(r?.handle.name || ""))
      .catch(() => say("File linking unavailable. Use Download Excel."));
  }, []);
  function start(o) {
    set(
      o || {
        name: "",
        phone: "",
        work: "",
        qty: 1,
        amount: "",
        advance: "",
        date: today,
        delivery: "",
        done: "",
        notes: "",
      },
    );
    window.scrollTo(0, 0);
  }
  async function updateFile(next, handle) {
    const blob = sheet(next);
    await archive(blob, filename);
    const old = handle ? null : await linked(undefined, link);
    if (!handle && !old) return "Order workbook updated in this browser.";
    const target = handle || old.handle;
    if ((await target.queryPermission({ mode: "readwrite" })) !== "granted")
      throw Error("Tap Sync Excel to renew file permission.");
    await writeFile(target, blob, old?.prior);
    connect(target.name);
    return "Updated " + target.name;
  }
  async function fileTask(type) {
    lock(true);
    say("");
    try {
      if (type === "unlink") {
        await syncOrders(() => linked(null, link));
        connect("");
        say("Order file unlinked. Your orders are unchanged.");
        return;
      }
      let h;
      if (type === "create")
        h = await window.showSaveFilePicker({
          suggestedName: filename,
          types: [
            {
              description: "Excel",
              accept: {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":
                  [".xlsx"],
              },
            },
          ],
        });
      else {
        const saved = await linked(undefined, link);
        if (
          !saved ||
          (await saved.handle.requestPermission({ mode: "readwrite" })) !==
            "granted"
        )
          throw Error("Allow file editing and try again.");
      }
      say(await syncOrders(() => updateFile(read(), h)));
    } catch (err) {
      if (err.name !== "AbortError") say(err.message);
    } finally {
      lock(false);
    }
  }
  async function commit(o) {
    if (busy) return;
    const current = read();
    if (JSON.stringify(current) !== JSON.stringify(orders)) {
      setOrders(current);
      set(null);
      say("Orders changed in another tab. Please review and try again.");
      return;
    }
    const next = o.id
      ? orders.map((r) => (r.id === o.id ? o : r))
      : [{ ...o, id: nextId(orders, "id", "ORD-") }, ...orders];
    try {
      lock(true);
      if (!(await put(storage, next))) {
        lock(false);
        return;
      }
    } catch {
      lock(false);
      say("Order not saved.");
      return;
    }
    setOrders(next);
    set(null);
    filter("All");
    search("");
    lock(true);
    say("Order saved · Updating Excel…");
    syncOrders(() => updateFile(read()))
      .then(say)
      .catch((e) => say("Order saved. Excel sync incomplete. " + e.message))
      .finally(() => lock(false));
  }
  const list = orders.filter(
    (o) =>
      matches(o, tab) &&
      [o.id, o.name, o.phone, o.work, o.delivery, o.date]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase().trim()),
  );
  return (
    <div className="biz orders">
      <div className="bizTitle">
        <h1>Order book</h1>
        {!draft && (
          <button className="primary" disabled={busy} onClick={() => start()}>
            <Plus />
            New order
          </button>
        )}
      </div>
      {notice && (
        <div className="orderNotice" role="status">
          {notice}
        </div>
      )}
      {draft ? (
        <OrderForm
          draft={draft}
          set={set}
          commit={commit}
          say={say}
          busy={busy}
          today={today}
        />
      ) : (
        <>
          <div className="counts">
            {tabs.map((t) => (
              <button
                key={t}
                aria-pressed={tab === t}
                onClick={() => filter(t)}
              >
                <span>{t === "All" ? "All orders" : t}</span>
                <strong>{orders.filter((o) => matches(o, t)).length}</strong>
              </button>
            ))}
          </div>
          <section className="orderExcel">
            <strong>
              <FileSpreadsheet />
              {connected || filename}
            </strong>
            <small>
              Separate order workbook · All orders, Pending and Completed.{" "}
              {connected
                ? "Saved orders update this file."
                : "Excel copy on this browser. Download a copy for backup."}
            </small>
            <div className="actions">
              {connected ? (
                <>
                  <button disabled={busy} onClick={() => fileTask("sync")}>
                    Sync Excel
                  </button>
                  <button disabled={busy} onClick={() => fileTask("unlink")}>
                    Unlink
                  </button>
                </>
              ) : (
                window.showSaveFilePicker && (
                  <button disabled={busy} onClick={() => fileTask("create")}>
                    Create & link once
                  </button>
                )
              )}
              <button onClick={() => downloadExcel(sheet(orders), filename)}>
                <Download />
                Download Excel
              </button>
            </div>
          </section>
          <section>
            <input
              type="search"
              aria-label="Search orders"
              placeholder="Search orders, phone, work or date"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
            {!list.length && (
              <div className="nothing">
                {orders.length
                  ? "No matching orders."
                  : "Use New order to book your first job."}
              </div>
            )}
            {list.map((o) => (
              <div className="job" key={o.id}>
                <div className="between">
                  <strong>{o.name}</strong>
                  <b className={o.done ? "complete" : ""}>
                    {o.done
                      ? "Completed"
                      : o.delivery < today
                        ? "Pending · Late"
                        : "Pending"}
                  </b>
                </div>
                <small>
                  {o.id} · {o.date} {o.phone && " · " + o.phone}
                </small>
                <p>
                  {o.work} × {o.qty}
                </p>
                <small>
                  Delivery {o.delivery}
                  {o.done && " · Completed " + o.done}
                </small>
                {o.notes && <small>{o.notes}</small>}
                <div className="jobTotals">
                  {[
                    ["Order", o.amount],
                    ["Advance", o.advance],
                    ["Balance", balance(o)],
                  ].map(([k, v]) => (
                    <div key={k}>
                      <small>{k}</small>
                      <strong>{money(v)}</strong>
                    </div>
                  ))}
                </div>
                <div className="actions">
                  <button disabled={busy} onClick={() => start(o)}>
                    <Pencil />
                    Edit
                  </button>
                  <button
                    className="toggleJob"
                    disabled={busy}
                    onClick={() => commit({ ...o, done: o.done ? "" : today })}
                  >
                    {o.done ? (
                      <>
                        <RotateCcw />
                        Reopen
                      </>
                    ) : (
                      <>
                        <Check />
                        Mark complete
                      </>
                    )}
                  </button>
                </div>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
