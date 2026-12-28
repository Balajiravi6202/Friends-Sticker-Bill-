import React, { useState, useEffect, useRef } from "react";
import { archive, excel, downloadExcel } from "./excel.js";
import { linked, sync, merge, readBook } from "./ledger.js";
import { FileSpreadsheet } from "lucide-react";
const mode = { mode: "readwrite" },
  opts = {
    types: [
      {
        description: "Excel workbook",
        accept: {
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
            ".xlsx",
          ],
        },
      },
    ],
  };
export default function Workbook({ all, line, onMerge }) {
  const [handle, setHandle] = useState(null),
    [message, say] = useState(""),
    [busy, lock] = useState(true);
  const input = useRef(null);
  const supported = !!window.showOpenFilePicker;
  useEffect(() => {
    linked()
      .then((h) => setHandle(h || null))
      .catch(() => say("File access unavailable."))
      .finally(() => lock(false));
  }, []);
  function check() {
    if (
      JSON.stringify(JSON.parse(localStorage.getItem("bills") || "[]")) !==
      JSON.stringify(all)
    )
      throw Error("Another tab saved a bill. Refresh first.");
  }
  async function task(fn) {
    lock(true);
    say("");
    try {
      check();
      await fn();
    } catch (e) {
      if (e.name !== "AbortError")
        say(
          e.name === "NotAllowedError"
            ? "Write permission was denied. Use Import for a browser copy."
            : e.message ||
                "Could not access Excel. Close the workbook and retry.",
        );
    } finally {
      lock(false);
    }
  }
  async function mergeHistory(history) {
    check();
    if (!onMerge(history)) throw Error("Unable to update this browser.");
    await archive(excel(history, line));
  }
  async function connect(h) {
    if ((await h.requestPermission(mode)) !== "granted")
      throw Error("File permission needed. Choose Import to read only.");
    const run = async () => {
      check();
      const result = await sync(h, all, line, true);
      await mergeHistory(result);
      await linked(h);
      setHandle(h);
      say("Synced · " + result.length + " bills in " + h.name);
    };
    if (navigator.locks) await navigator.locks.request("friends-excel", run);
    else await run();
  }
  async function create() {
    const h = await window.showSaveFilePicker({
      ...opts,
      suggestedName: "Friends-Billing.xlsx",
    });
    if ((await h.getFile()).size)
      throw Error("Choose Link existing Excel to keep the data in this file.");
    check();
    const s = await h.createWritable();
    await s.write(excel(all, line));
    await s.close();
    await linked(h);
    setHandle(h);
    say("Linked · " + h.name);
  }
  async function importFile(file) {
    const { history } = merge(await readBook(file, line), all, line);
    await mergeHistory(history);
    say(
      history.length -
        all.length +
        " bills imported. The original file is unchanged.",
    );
  }
  return (
    <section className="workbook">
      <strong>
        <FileSpreadsheet />
        {handle ? handle.name : "Excel workbook"}
      </strong>
      <small>
        {handle
          ? "New bills append to this file. Sync to read changes or renew permission."
          : supported
            ? "Link your Friends Billing workbook to merge past bills and append new ones to the same file."
            : "Import your Friends Billing .xlsx to see past bills. New bills stay in one workbook in this browser. This browser cannot update the original file."}
      </small>
      <fieldset disabled={busy}>
        {handle ? (
          <>
            <button
              className="green"
              onClick={() => task(() => connect(handle))}
            >
              Sync now
            </button>
            <button
              onClick={() =>
                task(async () => {
                  await linked(null);
                  setHandle(null);
                  say("Unlinked. Saved bills are unchanged.");
                })
              }
            >
              Unlink
            </button>
          </>
        ) : (
          <>
            {supported && (
              <button
                className="green"
                onClick={() =>
                  task(async () => {
                    const [h] = await window.showOpenFilePicker(opts);
                    await connect(h);
                  })
                }
              >
                Link existing Excel
              </button>
            )}
            {window.showSaveFilePicker && (
              <button onClick={() => task(create)}>Create & link once</button>
            )}
            <button onClick={() => input.current.click()}>Import a copy</button>
            <input
              type="file"
              accept=".xlsx"
              hidden
              style={{ display: "none" }}
              ref={input}
              onChange={(e) => {
                const f = e.target.files[0];
                e.target.value = "";
                if (f) task(() => importFile(f));
              }}
            />
          </>
        )}
        <button onClick={() => downloadExcel(excel(all, line))}>
          Download Excel copy
        </button>
      </fieldset>
      {message && <small role="status">{message}</small>}
    </section>
  );
}
