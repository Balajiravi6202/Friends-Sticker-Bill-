import { jsPDF } from "jspdf";
export function phone(v) {
  const n = v.replace(/[\s()+-]/g, "");
  return /^(91|0)?[6-9]\d{9}$/.test(n) ? "91" + n.slice(-10) : "";
}
export function billText(d) {
  const rs = (n) => "₹" + Number(n).toFixed(2);
  return [
    d.shop.name,
    d.shop.address,
    d.shop.phone,
    "Invoice " + d.num + " · " + d.date,
    d.name || "Walk-in customer",
    d.phone,
    ...d.items.map(
      (i) =>
        i.name +
        "  " +
        (i.unit === "Piece" ? "" : i.w + " × " + i.h + " " + i.unit + " · ") +
        i.qty +
        " × " +
        rs(i.rate) +
        (i.unit === "Piece" ? "" : " / sq ft") +
        " = " +
        rs(
          Math.round(
            i.qty *
              i.rate *
              (i.unit === "Piece"
                ? 1
                : (i.w * i.h) / (i.unit === "Inches" ? 144 : 1)) *
              100,
          ) / 100,
        ),
    ),
    "Subtotal  " + rs(d.sub),
    "Discount  " + rs(d.discount),
    "Tax (" + (d.tax || 0) + "%)  " + rs(d.taxAmt),
    "Total  " + rs(d.total),
    "Received (" + d.mode + ")  " + rs(d.paid),
    "Balance  " + rs(d.due),
    d.note,
    "Thank you for your business!",
  ]
    .filter(Boolean)
    .join("\n");
}
export function pdf(d) {
  const doc = new jsPDF(),
    c = document.createElement("canvas");
  c.width = 1240;
  c.height = 1754;
  const ctx = c.getContext("2d");
  let y = 0;
  function reset() {
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, c.width, c.height);
    y = 110;
  }
  function page() {
    doc.addImage(c.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
  }
  reset();
  for (const [index, s] of billText(d).split("\n").entries()) {
    ctx.font =
      index === 0
        ? "bold 46px sans-serif"
        : /^(Total |Invoice |Balance )/.test(s)
          ? "bold 33px sans-serif"
          : "29px sans-serif";
    let line = "";
    function draw() {
      if (y > 1650) {
        page();
        doc.addPage();
        reset();
      }
      ctx.fillStyle = index ? "#212631" : "#d53522";
      ctx.fillText(line, 78, y);
      y += 57;
      line = "";
    }
    for (let ch of s) {
      if (ctx.measureText(line + ch).width > 1084) draw();
      line += ch;
    }
    draw();
  }
  page();
  return new File([doc.output("blob")], d.num + ".pdf", {
    type: "application/pdf",
  });
}
export async function share(d) {
  const f = pdf(d);
  if (navigator.canShare?.({ files: [f] })) {
    try {
      await navigator.share({ files: [f] });
      return;
    } catch (e) {
      if (e.name === "AbortError") return;
    }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(f);
  a.download = f.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}
