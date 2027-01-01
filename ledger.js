import { nextId } from "./shared/ids.js";
import { parseLog, entries } from "./receipts.js";
import { unzipSync, strFromU8, strToU8, zipSync } from "fflate";
import { tables } from "./excel.js";
const fail = (
  msg = "Select a Friends Billing .xlsx with the original Bills, Items and Customers columns.",
) => {
  throw new Error(msg);
};
const seq = (d) => Number(d.num.slice(4));
export const nextNumber = (all) => nextId(all, "num", "INV-");
const names = ["Bills", "Items", "Customers"];
const moneyEq = (a, b) => Number.isFinite(+a) && Math.abs(+a - b) < 0.005;
const eq = (a, b) =>
  String(a ?? "") === String(b ?? "") ||
  (typeof b === "number" && moneyEq(a, b));
const same = (row, expected) =>
  row.length === expected.length && row.every((v, i) => eq(v, expected[i]));
const letter = (i) => String.fromCharCode(i + 65);
function parseXML(bytes) {
  if (!bytes) fail();
  const s = strFromU8(bytes);
  if (/<!DOCTYPE/i.test(s)) fail();
  const doc = new DOMParser().parseFromString(s, "application/xml");
  if (doc.querySelector("parsererror")) fail();
  return doc;
}
function sheetData(doc, strings, width) {
  let rows = [];
  for (const row of doc.querySelectorAll("sheetData > row")) {
    const arr = Array(width).fill("");
    for (const cell of row.querySelectorAll("c")) {
      const address = cell.getAttribute("r"),
        i = address.charCodeAt(0) - 65;
      if (i >= width) continue;
      if (!/^[A-Z]\d+$/.test(address) || cell.querySelector("f")) fail();
      const raw = cell.querySelector("v")?.textContent ?? "";
      arr[i] =
        cell.getAttribute("t") === "s"
          ? strings[Number(raw)]
          : cell.getAttribute("t") === "inlineStr"
            ? (cell.querySelector("is")?.textContent ?? "")
            : raw;
    }
    if (arr.some((x) => x !== "")) rows.push(arr);
  }
  return rows;
}
function toBills(rows, line) {
  const byId = new Map();
  for (const [
    num,
    date,
    name,
    phone,
    sub,
    discount,
    tax,
    taxAmt,
    total,
    paid,
    due,
    mode,
    note,
    shop,
    tel,
    address,
    history,
  ] of rows.Bills.slice(1)) {
    if (
      !/^INV-\d{1,12}$/.test(num) ||
      byId.has(num) ||
      !/^\d{4}-\d\d-\d\d$/.test(date)
    )
      fail();
    byId.set(num, {
      num,
      date,
      name,
      phone,
      sub: +sub,
      discount: +discount,
      tax: +tax,
      taxAmt: +taxAmt,
      total: +total,
      paid: +paid,
      payments: parseLog(history, { num, date, paid, mode }),
      due: +due,
      mode,
      note,
      shop: { name: shop, phone: tel, address },
      items: [],
    });
  }
  for (const [
    num,
    date,
    name,
    unit,
    w,
    h,
    qty,
    , // Skip the calculated area column. Keep rate and value aligned.
    rate,
    value,
  ] of rows.Items.slice(1)) {
    const b = byId.get(num),
      r = { name, unit, w, h, qty: +qty, rate: +rate };
    if (
      !b ||
      date !== b.date ||
      !["Inches", "Feet", "Piece"].includes(unit) ||
      !moneyEq(value, line(r))
    )
      fail();
    b.items.push(r);
  }
  const bills = [...byId.values()];
  for (const b of bills) {
    if (
      !b.items.length ||
      !moneyEq(
        b.sub,
        b.items.reduce((n, i) => n + line(i), 0),
      ) ||
      !moneyEq(b.total, b.sub - b.discount + b.taxAmt) ||
      !moneyEq(b.due, b.total - b.paid)
    )
      fail("Inconsistent amounts for " + b.num + ". Check the workbook.");
  }
  return bills;
}
export async function readBook(file, line) {
  if (
    !file ||
    !file.name.toLowerCase().endsWith(".xlsx") ||
    file.size > 20000000
  )
    fail();
  let size = 0;
  const files = unzipSync(new Uint8Array(await file.arrayBuffer()), {
    filter(entry) {
      size += entry.originalSize;
      if (
        size > 50000000 ||
        entry.name.includes("..") ||
        /vbaProject/i.test(entry.name)
      )
        fail();
      return true;
    },
  });
  const book = parseXML(files["xl/workbook.xml"]),
    rels = parseXML(files["xl/_rels/workbook.xml.rels"]);
  const strings = files["xl/sharedStrings.xml"]
    ? Array.from(
        parseXML(files["xl/sharedStrings.xml"]).querySelectorAll("si"),
        (e) => e.textContent,
      )
    : [];
  const rows = {},
    sheets = {},
    headers = tables([], line);
  for (const n of names) {
    const sheet = book.querySelector('sheet[name="' + n + '"]');
    const id = sheet?.getAttributeNS(
      "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "id",
    );
    const target = Array.from(rels.getElementsByTagName("Relationship"))
      .find((r) => r.getAttribute("Id") === id)
      ?.getAttribute("Target");
    if (!target) fail();
    const path = target.startsWith("/") ? target.slice(1) : "xl/" + target;
    const doc = parseXML(files[path]);
    rows[n] = sheetData(doc, strings, headers[n][0].length);
    if (
      n === "Bills" &&
      rows[n][0]?.[16] === "" &&
      rows[n].every((r) => !r[16])
    )
      rows[n][0][16] = "Payment history";
    if (!rows[n].length || !same(rows[n][0], headers[n][0])) fail();
    sheets[n] = { doc, path };
  }
  return { files, sheets, rows, bills: toBills(rows, line) };
}
export function merge(book, all, line) {
  const ids = new Map(book.bills.map((d) => [d.num, d])),
    add = [],
    updated = new Map();
  let incoming = false;
  for (const d of all) {
    const prior = ids.get(d.num);
    if (!prior) {
      add.push(d);
      continue;
    }
    const a = tables([prior], line),
      b = tables([d], line);
    const base = (row) => row.filter((_, i) => ![9, 10, 11, 16].includes(i));
    const previous = entries(prior),
      current = entries(d);
    const matches = previous
      .slice(0, current.length)
      .every(
        (p, i) =>
          p.date === current[i].date &&
          p.method === current[i].method &&
          moneyEq(p.amount, current[i].amount),
      );
    if (
      !matches ||
      !same(base(a.Bills[1]), base(b.Bills[1])) ||
      a.Items.length !== b.Items.length ||
      !a.Items.every((r, i) => same(r, b.Items[i]))
    )
      fail(
        "Different bills share " +
          d.num +
          ". No changes made. Check the invoice numbers.",
      );
    if (previous.length < current.length) updated.set(d.num, d);
    if (previous.length > current.length) incoming = true;
  }
  const combined = [
    ...book.bills.map((d) => updated.get(d.num) || d),
    ...add.reverse(),
  ];
  return {
    combined,
    updated,
    incoming,
    add,
    history: [...combined].sort((a, b) => seq(b) - seq(a)),
  };
}
function writeCell(row, col, v) {
  const doc = row.ownerDocument,
    ns = doc.documentElement.namespaceURI,
    make = (n) => doc.createElementNS(ns, n);
  const ref = letter(col) + row.getAttribute("r");
  let cell = row.querySelector('c[r="' + ref + '"]');
  if (!cell) {
    cell = make("c");
    cell.setAttribute("r", ref);
    row.append(cell);
  }
  cell.replaceChildren();
  if (typeof v === "number") {
    cell.removeAttribute("t");
    const value = make("v");
    value.textContent = String(v);
    cell.append(value);
  } else {
    cell.setAttribute("t", "inlineStr");
    const is = make("is"),
      t = make("t");
    t.textContent = v;
    is.append(t);
    cell.append(is);
  }
}
function appended(book, changes, line) {
  const fresh = tables(changes.add, line),
    before = tables(book.bills, line),
    after = tables(changes.combined, line);
  for (const name of names) {
    const { doc, path } = book.sheets[name],
      data = doc.querySelector("sheetData"),
      ns = doc.documentElement.namespaceURI;
    const rows = [...data.querySelectorAll("row")];
    if (
      rows.length !== book.rows[name].length ||
      rows.some((row, i) => Number(row.getAttribute("r")) !== i + 1) ||
      doc.querySelector("sheetProtection,tableParts")
    )
      fail("The linked sheet has a custom layout. Import a copy instead.");
    let count = rows.length;
    if (name === "Bills") {
      if (
        !rows[0].querySelector('c[r="Q1"]') ||
        !rows[0].querySelector('c[r="Q1"]').textContent
      )
        writeCell(rows[0], 16, "Payment history");
      for (let i = 1; i < count; i++) {
        if (changes.updated.has(book.bills[i - 1].num)) {
          for (const j of [9, 10, 11, 16])
            writeCell(rows[i], j, after.Bills[i][j]);
        } else if (!book.rows.Bills[i][16] && after.Bills[i][16])
          writeCell(rows[i], 16, after.Bills[i][16]);
      }
    }
    if (name === "Customers") {
      if (
        count !== before.Customers.length ||
        book.rows.Customers.some((r, i) => !same(r, before.Customers[i]))
      )
        fail("Customer totals differ from invoice records. File unchanged.");
      for (let i = 1; i < count; i++)
        for (let j = 2; j < 6; j++)
          if (!eq(book.rows.Customers[i][j], after.Customers[i][j]))
            writeCell(rows[i], j, after.Customers[i][j]);
    }
    const extra =
      name === "Customers"
        ? after.Customers.slice(count)
        : fresh[name].slice(1);
    for (const values of extra) {
      const row = doc.createElementNS(ns, "row");
      row.setAttribute("r", String(++count));
      data.append(row);
      values.forEach((v, i) => writeCell(row, i, v));
    }
    for (const tag of ["dimension", "autoFilter"]) {
      const el = doc.querySelector(tag),
        range = el?.getAttribute("ref");
      if (range)
        el.setAttribute(
          "ref",
          range
            .replace(/:P(\d+)$/, name === "Bills" ? ":Q$1" : ":P$1")
            .replace(/\d+$/, String(count)),
        );
    }
    book.files[path] = strToU8(new XMLSerializer().serializeToString(doc));
  }
  return new Blob([zipSync(book.files)], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
}
export function linked(handle, key = "link") {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("FriendsBillingExcel", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction(
          "files",
          handle === undefined ? "readonly" : "readwrite",
        ),
        store = tx.objectStore("files");
      try {
        const req =
          handle === undefined
            ? store.get(key)
            : handle === null
              ? store.delete(key)
              : store.put(handle, key);
        tx.oncomplete = () => {
          db.close();
          resolve(req.result);
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error);
        };
      } catch (err) {
        db.close();
        reject(err);
      }
    };
  });
}
export async function sync(handle, all, line, allowImport = false) {
  const f = await handle.getFile(),
    book = await readBook(f, line),
    change = merge(book, all, line);
  if (!allowImport && (change.incoming || change.history.length !== all.length))
    fail(
      "The Excel file has new bills. Open History and sync before billing again.",
    );
  if (change.add.length || change.updated.size) {
    const blob = appended(book, change, line);
    const latest = await handle.getFile();
    if (latest.lastModified !== f.lastModified || latest.size !== f.size)
      fail("File changed. Sync again.");
    const stream = await handle.createWritable();
    try {
      await stream.write(blob);
      await stream.close();
    } catch (err) {
      await stream.abort().catch(() => {});
      throw err;
    }
  }
  return change.history;
}
let queue = Promise.resolve();
export function saveLedger(all, line) {
  const run = async () => {
    const handle = await linked();
    if (handle) {
      if ((await handle.queryPermission({ mode: "readwrite" })) !== "granted")
        fail("Permission needed. Tap Sync in History.");
      await sync(handle, all, line);
    }
    return handle?.name;
  };
  queue = queue
    .catch(() => {})
    .then(() =>
      navigator.locks ? navigator.locks.request("friends-excel", run) : run(),
    );
  return queue;
}
