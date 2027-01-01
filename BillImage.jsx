import { paymentQR } from "./Upi.jsx";
import React, { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";

import { phone } from "./mobile.js";
export { phone };

const ink = "#102e43",
  muted = "#516375",
  coral = "#ff623c",
  teal = "#007365",
  white = "#fff";
export function paint(d, money, line) {
  const canvas = document.createElement("canvas"),
    c = canvas.getContext("2d");
  const font = (size, bold) =>
    (c.font = (bold ? "700 " : "400 ") + size + "px Arial, sans-serif");
  const segmenter = Intl.Segmenter
    ? new Intl.Segmenter("ta", { granularity: "grapheme" })
    : null;
  function wrap(s, size, width, bold = false) {
    font(size, bold);
    const lines = [];
    for (const para of String(s).split("\n")) {
      let buf = "";
      for (const word of para.split(/\s+/)) {
        if (c.measureText(buf + " " + word).width > width && buf) {
          lines.push(buf);
          buf = "";
        }
        if (c.measureText(word).width > width) {
          for (const g of segmenter ? segmenter.segment(word) : word) {
            const ch = g.segment || g;
            if (c.measureText(buf + ch).width > width) {
              lines.push(buf);
              buf = "";
            }
            buf += ch;
          }
        } else buf += (buf ? " " : "") + word;
      }
      lines.push(buf);
    }
    return lines;
  }
  // Layout first so short receipts have no empty lower half.
  const pages = [[]];
  let height = 0;
  function add(h, draw, keep = 0) {
    if (height + h + keep > 2400 && height) {
      pages.push([]);
      height = 0;
    }
    pages.at(-1).push({ h, draw });
    height += h;
  }
  function label(
    s,
    x,
    y,
    size,
    color = ink,
    bold = false,
    right = false,
    width = 1000,
  ) {
    font(size, bold);
    c.fillStyle = color;
    c.textAlign = right ? "right" : "left";
    c.fillText(s, x, y, width);
  }
  function box(x, y, w, h, color, r = 0) {
    c.fillStyle = color;
    c.beginPath();
    if (r && c.roundRect) c.roundRect(x, y, w, h, r);
    else c.rect(x, y, w, h);
    c.fill();
  }
  function blend(x, y, w, from, to) {
    const g = c.createLinearGradient(x, y, x + w, y);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    return g;
  }
  const outstanding = Number(d.due) > 0;
  const rule = (y) => box(60, y, 960, 2, "#e0e7ea");
  const contact = [d.shop.phone, d.shop.address]
    .filter(Boolean)
    .join("   •   ");
  if (contact)
    for (const s of wrap(contact, 29, 955))
      add(44, (y) => label(s, 60, y + 30, 29, muted));
  add(76, (y) => {
    label("BILLED TO", 60, y + 51, 26, teal, true);
    const state = outstanding ? (+d.paid > 0 ? "PART PAID" : "UNPAID") : "PAID IN FULL";
    box(742, y + 11, 278, 56, outstanding ? "#fff0e3" : "#d6f8ee", 28);
    const color = outstanding ? "#a43d0a" : teal;
    box(769, y + 31, 16, 16, color, 8);
    label(state, 802, y + 49, 27, color, true, false, 198);
  }, 60);
  for (const s of wrap(d.name || "Walk-in customer", 38, 950, true))
    add(55, (y) => label(s, 60, y + 38, 38, ink, true));
  if (d.phone) add(48, (y) => label(d.phone, 60, y + 32, 30, muted));
  function tableHeader(y) {
    box(48, y + 25, 984, 70, ink, 16);
    label("ITEMS & SERVICES", 78, y + 70, 27, white, true);
    label("AMOUNT", 1000, y + 70, 27, white, true, true);
  }
  d.items.forEach((i, k) => {
    const description =
      i.unit === "Piece"
        ? i.qty + " × " + money(i.rate) + " each"
        : i.w +
          " × " +
          i.h +
          " " +
          (i.unit === "Feet" ? "ft" : "in") +
          "   ·   Qty " +
          i.qty +
          "   ·   " +
          money(i.rate) +
          "/sq ft";
    const names = wrap(i.name.trim(), 37, 565, true);
    const details = wrap(description, 30, 878);
    const itemHeight = names.length * 55 + details.length * 46 + 42;
    if (!k || height + itemHeight > 2400)
      add(114, tableHeader, Math.min(itemHeight, 2286));
    names.forEach((s, j) =>
      add(
        55,
        (y) => {
          if (!j) {
            box(59, y + 2, 54, 48, "#e3f6f1", 12);
            label(String(k + 1).padStart(2, "0"), 69, y + 36, 27, teal, true, false, 36);
            label(money(line(i)), 1016, y + 40, 37, ink, true, true, 288);
          }
          label(s, 136, y + 39, 37, ink, true, false, 565);
        },
        50,
      ),
    );
    for (const s of details)
      add(46, (y) => label(s, 136, y + 33, 30, muted));
    add(42, (y) => rule(y + 17));
  });
  const sums = [["Subtotal", money(d.sub)]];
  if (+d.discount) sums.push(["Discount", "− " + money(d.discount)]);
  if (+d.tax) sums.push(["Tax (" + d.tax + "%)", money(d.taxAmt)]);
  const pay = paymentQR(d);
  add(59 * sums.length + 312 + (pay ? 396 : 0), (y) => {
    for (const [name, value] of sums) {
      label(name, 64, y + 36, 33, muted);
      label(value, 1016, y + 36, 33, ink, false, true, 535);
      y += 59;
    }
    y += 12;
    box(48, y, 984, 273, "#edf5f6", 25);
    box(48, y, 984, 107, blend(48, y, 984, "#083b4c", "#007467"), 25);
    label("Grand total", 82, y + 70, 41, white, true);
    label(money(d.total), 996, y + 72, 54, white, true, true, 633);
    label("Received · " + d.mode, 82, y + 162, 32, muted, false, false, 405);
    label(money(d.paid), 996, y + 162, 35, ink, true, true, 485);
    box(82, y + 185, 914, 2, "#d3e3e6");
    const accent = outstanding ? "#b63c15" : teal;
    label("Balance due", 82, y + 240, 35, accent, true);
    label(money(d.due), 996, y + 240, 41, accent, true, true, 565);
    if (pay) {
      y += 298;
      box(48, y, 984, 368, "#eaf6f4", 26);
      box(65, y + 10, 348, 348, white, 15);
      const n = pay.qr.getModuleCount(),
        scale = Math.floor(344 / (n + 8)),
        offset = Math.floor((348 - n * scale) / 2);
      c.fillStyle = "#000";
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++)
          if (pay.qr.isDark(i, j))
            c.fillRect(
              65 + offset + j * scale,
              y + 10 + offset + i * scale,
              scale,
              scale,
            );
      label("SCAN TO PAY   /   UPI", 452, y + 65, 28, teal, true);
      label(money(d.due), 452, y + 133, 54, ink, true, false, 544);
      label(pay.name, 452, y + 194, 35, ink, true, false, 544);
      label(pay.id, 452, y + 241, 31, muted, false, false, 544);
      label(
        pay.staticCode
          ? "Enter the balance shown."
          : "Check amount before paying.",
        452,
        y + 310,
        29,
        teal,
        true,
        false,
        544,
      );
    }
  });
  if (d.note)
    for (const s of wrap(d.note, 30, 954))
      add(48, (y) => label(s, 62, y + 34, 30, muted));
  return pages.map((rows, index) => {
    canvas.width = 1080;
    canvas.height = rows.reduce((h, r) => h + r.h, 413);
    const H = canvas.height;
    box(0, 0, 1080, H, white);
    box(0, 0, 1080, 254, blend(0, 0, 1080, "#0c243c", "#05675f"));
    c.save();
    c.strokeStyle = "#8ffce331";
    c.lineWidth = 2;
    for (let k = 0; k < 16; k++) {
      c.beginPath();
      c.moveTo(430 + k * 22, 255);
      c.bezierCurveTo(815, 214 - k * 8, 870 + k * 12, 40, 1080, 18 - k * 9);
      c.stroke();
    }
    c.restore();
    // Folded sticker mark, drawn locally so exported bills need no image request.
    box(58, 43, 90, 90, coral, 23);
    box(79, 63, 49, 11, white);
    box(79, 73, 12, 40, white);
    box(90, 83, 28, 10, white);
    c.beginPath();
    c.moveTo(116, 133);
    c.lineTo(116, 101);
    c.lineTo(148, 101);
    c.fillStyle = "#ffcfaf";
    c.fill();
    label(d.shop.name, 174, 105, 51, white, true, false, 844);
    box(60, 160, 960, 2, "#ffffff40");
    label("INVOICE", 60, 219, 28, "#87f1d8", true);
    label(d.num, 211, 219, 33, white, true, false, 490);
    label(d.date.split("-").reverse().join(" / "), 1018, 219, 31, white, true, true, 304);
    box(0, 254, 1080, 7, "#58dac4");
    box(0, 254, 178, 7, coral);
    let y = 282;
    for (const row of rows) {
      row.draw(y);
      y += row.h;
    }
    c.setLineDash([12, 9]);
    c.strokeStyle = "#bdcbd5";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(60, y + 25);
    c.lineTo(1020, y + 25);
    c.stroke();
    box(60, H - 72, 9, 36, coral, 4);
    label("Thank you for your business!", 87, H - 43, 31, teal, true);
    label(
      index + 1 + " / " + pages.length,
      1018,
      H - 43,
      27,
      muted,
      true,
      true,
    );
    return new Promise((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(
                new File(
                  [blob],
                  d.num + (pages.length > 1 ? "-" + (index + 1) : "") + ".png",
                  { type: "image/png" },
                ),
              )
            : reject(Error()),
        "image/png",
      ),
    );
  });
}
function download(p) {
  const a = document.createElement("a");
  a.href = p.url;
  a.download = p.file.name;
  a.click();
}
export default function BillImage({ bill, money, line }) {
  const [pages, set] = useState([]),
    [msg, say] = useState("Preparing image…");
  useEffect(() => {
    set([]);
    say("Preparing image…");
    let disposed = false,
      images = [];
    document.fonts.ready
      .then(() => Promise.all(paint(bill, money, line)))
      .then((files) => {
        if (disposed) return;
        images = files.map((file) => ({
          file,
          url: URL.createObjectURL(file),
        }));
        set(images);
        say("");
      })
      .catch(() => {
        if (!disposed) say("Could not make the image. Use Print / PDF instead.");
      });
    return () => {
      disposed = true;
      images.forEach((i) => URL.revokeObjectURL(i.url));
    };
  }, [bill]);
  async function send() {
    const files = pages.map((p) => p.file);
    try {
      if (navigator.share && navigator.canShare?.({ files })) {
        say("");
        await navigator.share({ files });
        return;
      }
    } catch (e) {
      if (e.name === "AbortError") return;
    }
    if (files.length === 1) download(pages[0]);
    say(
      files.length === 1
        ? "PNG downloaded. Attach it in WhatsApp."
        : "Download each page below and attach the PNGs in WhatsApp.",
    );
  }
  return (
    <section className="wa">
      <strong>
        Bill image {phone(bill.phone) && " · +" + phone(bill.phone)}
      </strong>
      <div className="actions">
        <button className="sendImg" disabled={!pages.length} onClick={send}>
          <Share2 />
          Share to WhatsApp
        </button>
        {pages.length === 1 && (
          <button onClick={() => download(pages[0])}>
            <Download />
            Save PNG
          </button>
        )}
      </div>
      <small>
        Choose WhatsApp and select the customer. Only share with their
        permission.
      </small>
      {msg && <p role="status">{msg}</p>}
      {pages.map(({ url, file }, i) => (
        <div key={url}>
          <img
            className="billPreview"
            src={url}
            alt={"Invoice " + bill.num + " page " + (i + 1)}
          />
          {pages.length > 1 && (
            <button onClick={() => download(pages[i])}>
              Save PNG · {file.name}
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
