// A format check cannot establish ownership or WhatsApp availability.
export function mobile(value) {
  if (typeof value !== "string") return "";
  const match = value.trim().match(/^(?:\+91[ -]?)?([6-9](?:[ -]?\d){9})$/);
  return match ? match[1].replace(/[ -]/g, "") : "";
}
export const mobileHint = "Enter 10 digits starting with 6, 7, 8 or 9.";
