import { entries } from "../receipts.js";
import { line } from "./billing.js";
import { money, toPaise } from "../shared/format.js";
import { phone } from "../mobile.js";

const shift = (date, days) =>
  new Date(Date.parse(date) + days * 86400000).toISOString().slice(0, 10);
const norm = (s) =>
  String(s || "")
    .normalize()
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
const dayLabel = (d) =>
  new Date(d).toLocaleDateString("en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function period(q, day, fallback) {
  const date = q.match(/\b\d{4}-\d\d-\d\d\b/)?.[0];
  if (date) {
    if (!Number.isFinite(Date.parse(date)) || shift(date, 0) !== date)
      return null;
    return [date, date];
  }
  const last = /last|previous|கடந்த|போன|pona/.test(q);
  if (/week|வாரம்|வாரத்|vaaram|varam|vaarath/.test(q)) {
    const monday = shift(
      day,
      (-(new Date(day).getUTCDay() + 6) % 7) - (last ? 7 : 0),
    );
    return [monday, shift(monday, 6)];
  }
  if (/month|மாத|ma+th?a?m|maasam/.test(q)) {
    let first = day.slice(0, 7) + "-01";
    if (last) first = shift(first, -1).slice(0, 7) + "-01";
    return [first, shift(shift(first, 32).slice(0, 7) + "-01", -1)];
  }
  if (
    /tomorrow|tmrw|நாளை|நாளக்கி|நாளைக|naa?lai|naa?laik|naala|nalaki|naliku/.test(
      q,
    )
  )
    return [shift(day, 1), shift(day, 1)];
  if (/yesterday|நேற்|நேத்த|neth|netr/.test(q))
    return [shift(day, -1), shift(day, -1)];
  if (
    /today|இன்று|இன்றை|இன்னைக்கு|இன்னிக்கி|inna|iniku|indru|inniku|inai/.test(q)
  )
    return [day, day];
  return fallback;
}

export function answer(question, { bills = [], orders = [], day }) {
  const q = norm(question);
  const help = {
    title: "எதைப் பார்க்கணும்?",
    note: "Collection, balance, delivery, sales அல்லது top service பற்றி கேளுங்க. தேதிக்கு YYYY-MM-DD பயன்படுத்தலாம்.",
  };
  if (
    /profit|expense|லாப|செலவு|delete|remove|மாற்று|அழி|refund|\d+ days|\d+ நாட்கள்/.test(
      q,
    )
  )
    return help;
  const delivery =
    /deliver|டெலிவரி|டெலிவெரி|விநியோக|order|ஆர்டர்|ஆர்டர|டெலிவ/.test(q);
  const top =
    /top|most|அதிக|athiga|adhiga|adiga|athika|adhika|best|fast moving|neraya|அதிகம்/.test(
      q,
    ) &&
    /sell|sold|service|item|product|sale|work|சேவை|விற்|பொருள்|வேலை|வித்த|சர்வீஸ்|vith|virta|vitr|vik/.test(
      q,
    );
  const due =
    /balanc|pending|unpaid|நிலுவை|பாக்கி|baaki|bakki|பாக்கீ|கடன்|\bdue\b|outstanding/.test(
      q,
    );
  const collection =
    /collect|received|paid|வரவு|வசூல்|ரொக்க|யூபிஐ|கார்டு|வந்த|கலெக்|vasool|vasul|vantha|payment|பணம்|upi|cash|card/.test(
      q,
    );
  const sales = /sales?|விற்பனை|விற்ற|சேல்ஸ்|bill|invoice|பில்/.test(q);
  if (!(delivery || top || due || collection || sales)) return help;
  const range = period(
    q,
    day,
    top ? period("week", day) : due || delivery ? ["", ""] : [day, day],
  );
  if (!range) return { title: "சரியான தேதியை உள்ளிடுங்க", note: "YYYY-MM-DD" };
  const [from, to] = range;
  const when = !from
    ? "அனைத்து தேதிகள்"
    : dayLabel(from) + (to !== from ? " – " + dayLabel(to) : "");
  const match = (d) => !from || (d >= from && d <= to);
  const rs = (p) => money(p / 100);
  if (delivery) {
    const rows = orders
      .filter((o) => !o.done && match(o.delivery))
      .sort((a, b) => String(a.delivery).localeCompare(String(b.delivery)))
      .map((o) => [
        o.name || o.id,
        [o.id, o.work + " × " + o.qty, o.delivery].join(" · "),
        "",
      ]);
    return {
      title: "டெலிவரி",
      when,
      value: rows.length + " orders",
      rows,
      note: rows.length
        ? "முடிக்க வேண்டிய ஆர்டர்கள்"
        : "டெலிவரி எதுவும் இல்லை.",
    };
  }
  const list = bills.filter((b) => match(b.date));
  if (top) {
    const items = new Map();
    for (const b of list)
      for (const item of b.items || []) {
        const key = norm(item.name) || "other";
        const row = items.get(key) || {
          name: item.name?.trim() || "Other",
          qty: 0,
          total: 0,
        };
        row.qty += Number(item.qty);
        row.total += toPaise(line(item));
        items.set(key, row);
      }
    const ranked = [...items.values()].sort(
      (a, b) => b.qty - a.qty || b.total - a.total,
    );
    const rows = ranked
      .slice(0, 5)
      .map((i) => [i.name, "Qty " + Number(i.qty.toFixed(3)), rs(i.total)]);
    return {
      title: "அதிகம் விற்ற சேவை",
      when,
      value: ranked[0]?.name || "விற்பனை இல்லை",
      rows,
      note: "எண்ணிக்கை (Qty) அடிப்படையில் முதல் 5 · வரி, தள்ளுபடிக்கு முன்",
    };
  }
  if (due) {
    const groups = new Map();
    let total = 0,
      count = 0;
    for (const b of list) {
      const amount = toPaise(b.due);
      if (!(amount > 0)) continue;
      const id = phone(b.phone || "");
      const key = id || b.num;
      const group = groups.get(key) || {
        name: b.name?.trim() || "Walk-in",
        refs: [],
        sum: 0,
      };
      group.refs.push(b.num);
      group.sum += amount;
      total += amount;
      count++;
      groups.set(key, group);
    }
    return {
      title: "வசூலிக்க வேண்டியது",
      when,
      value: rs(total),
      note: count
        ? count + " bills · பில் தேதிப்படி தற்போதைய நிலுவை"
        : "நிலுவை இல்லை.",
      rows: [...groups.values()]
        .sort((a, b) => b.sum - a.sum)
        .map((g) => [g.name, g.refs.join(", "), rs(g.sum)]),
    };
  }
  if (collection) {
    const method = /upi|யூபிஐ/.test(q)
      ? "UPI"
      : /cash|ரொக்க/.test(q)
        ? "Cash"
        : /card|கார்டு/.test(q)
          ? "Card"
          : "";
    let count = 0,
      total = 0;
    const by = new Map();
    for (const b of bills)
      for (const p of entries(b)) {
        if (!match(p.date) || (method && p.method !== method)) continue;
        const amount = toPaise(p.amount);
        total += amount;
        count++;
        by.set(p.method, (by.get(p.method) || 0) + amount);
      }
    return {
      title: (method ? method + " " : "") + "வசூல்",
      when,
      value: rs(total),
      note: count + " receipts · பணம் பெற்ற தேதிப்படி. தனி QR பதிவுகள் சேராது.",
      rows: [...by].map(([m, p]) => [m, "", rs(p)]),
    };
  }
  return {
    title: "மொத்த விற்பனை",
    when,
    value: rs(list.reduce((s, b) => s + toPaise(b.total), 0)),
    note: list.length + " bills · பில் தேதிப்படி",
    rows: [],
  };
}
