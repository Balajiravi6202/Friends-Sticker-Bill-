export function downloadBlob(blob, filename) {
  const anchor = document.createElement("a");
  anchor.href = URL.createObjectURL(blob);
  anchor.download = filename;
  anchor.click();
  // The Android bridge reads the blob asynchronously.
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
}
function csvCell(value) {
  const escaped = String(value)
    .replace(/^\s*[=+@-]/, "'$&")
    .replaceAll('"', '""');
  return '"' + escaped + '"';
}
export function csvText(rows) {
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n");
}
export function downloadCsv(rows, filename) {
  downloadBlob(
    new Blob([csvText(rows)], { type: "text/csv;charset=utf-8" }),
    filename,
  );
}
