import { logText } from "./receipts.js";
import { zipSync, strToU8 } from "fflate";
const root = "http://schemas.openxmlformats.org/",
  ss = root + "spreadsheetml/2006/main",
  rel = root + "officeDocument/2006/relationships",
  mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
const esc = (v) =>
  String(v ?? "")
    .replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function workbook(sheets) {
  const files = {},
    add = (p, s) =>
      (files[p] = strToU8(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + s,
      ));
  const relationships = (entries) =>
    '<Relationships xmlns="' +
    root +
    'package/2006/relationships">' +
    entries
      .map(
        ([type, path], i) =>
          '<Relationship Id="rId' +
          (i + 1) +
          '" Type="' +
          rel +
          "/" +
          type +
          '" Target="' +
          path +
          '"/>',
      )
      .join("") +
    "</Relationships>";
  const names = Object.keys(sheets),
    map = (fn) => names.map((n, i) => fn(n, i + 1)).join("");
  add("_rels/.rels", relationships([["officeDocument", "xl/workbook.xml"]]));
  add(
    "[Content_Types].xml",
    '<Types xmlns="' +
      root +
      'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="' +
      mime +
      'sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="' +
      mime +
      'styles+xml"/>' +
      map(
        (n, i) =>
          '<Override PartName="/xl/worksheets/sheet' +
          i +
          '.xml" ContentType="' +
          mime +
          'worksheet+xml"/>',
      ) +
      "</Types>",
  );
  add(
    "xl/workbook.xml",
    '<workbook xmlns="' +
      ss +
      '" xmlns:r="' +
      rel +
      '"><sheets>' +
      map(
        (n, i) =>
          '<sheet name="' + n + '" sheetId="' + i + '" r:id="rId' + i + '"/>',
      ) +
      "</sheets></workbook>",
  );
  add(
    "xl/_rels/workbook.xml.rels",
    relationships([
      ...names.map((n, i) => [
        "worksheet",
        "worksheets/sheet" + (i + 1) + ".xml",
      ]),
      ["styles", "styles.xml"],
    ]),
  );
  add(
    "xl/styles.xml",
    '<styleSheet xmlns="' +
      ss +
      '"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF006E5B"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf xfId="0"/><xf xfId="0" fontId="1" fillId="2" applyFill="1" applyFont="1"/><xf xfId="0" numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>',
  );
  const col = (i) => String.fromCharCode(65 + i);
  names.forEach((name, k) => {
    const rows = sheets[name];
    const columns = rows[0]
      .map(
        (h, i) =>
          '<col min="' +
          (i + 1) +
          '" max="' +
          (i + 1) +
          '" width="' +
          (/Name|Note|Address|Item|Customer|Shop/.test(h) ? 32 : 19) +
          '" customWidth="1"/>',
      )
      .join("");
    let data = rows
      .map(
        (row, j) =>
          '<row r="' +
          (j + 1) +
          '" ht="21" customHeight="1">' +
          row
            .map(
              (v, i) =>
                '<c r="' +
                col(i) +
                (j + 1) +
                '" ' +
                (typeof v === "number"
                  ? 's="2"><v>' + v + "</v>"
                  : 's="' +
                    (j ? 0 : 1) +
                    '" t="inlineStr"><is><t xml:space="preserve">' +
                    esc(v) +
                    "</t></is>") +
                "</c>",
            )
            .join("") +
          "</row>",
      )
      .join("");
    add(
      "xl/worksheets/sheet" + (k + 1) + ".xml",
      '<worksheet xmlns="' +
        ss +
        '"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>' +
        columns +
        "</cols><sheetData>" +
        data +
        '</sheetData><autoFilter ref="A1:' +
        col(rows[0].length - 1) +
        rows.length +
        '"/></worksheet>',
    );
  });
  return new Blob([zipSync(files)], { type: mime + "sheet" });
}
export function excel(all, line) {
  return workbook(tables([...all].reverse(), line));
}
export function tables(all, line) {
  const Bills = [
      [
        "Invoice",
        "Date",
        "Customer",
        "Phone",
        "Subtotal ₹",
        "Discount ₹",
        "Tax %",
        "Tax ₹",
        "Total ₹",
        "Received ₹",
        "Due ₹",
        "Method",
        "Notes",
        "Shop",
        "Shop phone",
        "Address",
        "Payment history",
      ],
    ],
    Items = [
      [
        "Invoice",
        "Date",
        "Item",
        "Unit",
        "Width",
        "Height",
        "Quantity",
        "Sq ft total",
        "Rate ₹",
        "Amount ₹",
      ],
    ],
    Customers = [
      ["Customer", "Phone", "Bills", "Billed ₹", "Received ₹", "Due ₹"],
    ],
    byPhone = new Map();
  for (const d of all) {
    const name = d.name || "Walk-in customer";
    Bills.push([
      d.num,
      d.date,
      name,
      d.phone,
      d.sub,
      +d.discount,
      +d.tax,
      d.taxAmt,
      d.total,
      +d.paid,
      d.due,
      d.mode,
      d.note,
      d.shop.name,
      d.shop.phone,
      d.shop.address,
      logText(d),
    ]);
    for (const r of d.items) {
      let area = r.unit !== "Piece";
      Items.push([
        d.num,
        d.date,
        r.name,
        r.unit,
        area ? +r.w : "",
        area ? +r.h : "",
        +r.qty,
        area ? (r.w * r.h * r.qty) / (r.unit === "Inches" ? 144 : 1) : "",
        +r.rate,
        line(r),
      ]);
    }
    const digits = d.phone.replace(/\D/g, ""),
      key = digits ? digits.slice(-10) : d.num;
    if (!byPhone.has(key)) byPhone.set(key, [name, d.phone, 0, 0, 0, 0]);
    const entry = byPhone.get(key);
    entry[2]++;
    entry[3] += d.total;
    entry[4] += Number(d.paid);
    entry[5] += d.due;
  }
  Customers.push(...byPhone.values());
  return { Bills, Items, Customers };
}
export function downloadExcel(blob, filename = "Friends-Billing.xlsx") {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
export function archive(blob, filename = "Friends-Billing.xlsx") {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("FriendsBillingExcel", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("files");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result,
        tx = db.transaction("files", "readwrite");
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
      tx.objectStore("files").put(blob, filename);
    };
  });
}
