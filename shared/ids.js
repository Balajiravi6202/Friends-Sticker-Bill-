export function nextId(records, field, prefix) {
  const max = records.reduce(
    (highest, record) =>
      Math.max(highest, Number(record[field].slice(prefix.length))),
    0,
  );
  return prefix + String(max + 1).padStart(4, "0");
}
