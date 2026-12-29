import { paymentQR } from "./Upi.jsx";
import React, { useEffect, useState } from "react";
import { Download, Share2 } from "lucide-react";

export function phone(v) {
  const n = v.replace(/[\s()+-]/g, "");
  return /^(91|0)?[6-9]\d{9}$/.test(n) ? "91" + n.slice(-10) : "";
}

const ink = "#122438",
  muted = "#516375",
  coral = "#ff623c",
  teal = "#006e5b",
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
  const rule = (y) => box(60, y, 960, 2, "#e0e7ea");
  const contact = [d.shop.phone, d.shop.address]
    .filter(Boolean)
    .join("   •   ");
  if (contact)
    for (const s of wrap(contact, 29, 955))
      add(44, (y) => label(s, 60, y + 30, 29, muted));
  add(69, (y) => label("BILLED TO", 60, y + 48, 25, teal, true), 60);
  for (const s of wrap(d.name || "Walk-in customer", 38, 950, true))
    add(55, (y) => label(s, 60, y + 38, 38, ink, true));
  if (d.phone) add(48, (y) => label(d.phone, 60, y + 32, 30, muted));
  add(
    114,
    (y) => {
      box(48, y + 25, 984, 70, "#eaf0f4", 15);
      label("ITEM  /  DETAILS", 78, y + 70, 26, muted, true);
      label("AMOUNT", 1000, y + 70, 26, muted, true, true);
    },
    118,
  );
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
    wrap(i.name.trim(), 37, 614, true).forEach((s, j) =>
      add(
        55,
        (y) => {
          if (!j) {
            label(String(k + 1).padStart(2, "0"), 60, y + 39, 25, teal, true);
            label(money(line(i)), 1016, y + 40, 37, ink, true, true, 288);
          }
          label(s, 120, y + 39, 37, ink, true, false, 615);
        },
        50,
      ),
    );
    for (const s of wrap(description, 30, 886))
      add(46, (y) => label(s, 120, y + 30, 30, muted));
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
    box(48, y, 984, 273, ink, 30);
    label("Total", 86, y + 77, 47, white, true);
    label(money(d.total), 992, y + 77, 54, white, true, true, 648);
    box(86, y + 105, 908, 2, "#425468");
    label("Received · " + d.mode, 86, y + 164, 33, "#d0dce6");
    label(money(d.paid), 992, y + 164, 35, white, true, true, 543);
    const accent = d.due ? "#ffac84" : "#76eed2";
    label(
      d.due ? "Balance due" : "Paid in full",
      86,
      y + 231,
      36,
      accent,
      true,
    );
    label(money(d.due), 992, y + 231, 39, accent, true, true, 548);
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
    box(0, 0, 1080, 246, ink);
    for (let i = 0; i < 3; i++) {
      c.save();
      c.translate(108, 112 - i * 19);
      c.scale(1, 0.53);
      c.rotate(Math.PI / 4);
      box(-35, -35, 70, 70, ["#69e2cc", white, coral][i], 8);
      c.restore();
    }
    label(d.shop.name, 186, 109, 52, white, true, false, 832);
    label("INVOICE   /   " + d.num, 60, 199, 31, "#86efd8", true);
    label(
      d.date.split("-").reverse().join(" / "),
      1016,
      199,
      31,
      white,
      true,
      true,
    );
    box(0, 246, 780, 9, coral);
    box(780, 246, 300, 9, "#69e2cc");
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
    label("Thank you for your business!", 60, H - 43, 31, teal, true);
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
      .catch(() => say("Could not make the image. Use Print / PDF instead."));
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
