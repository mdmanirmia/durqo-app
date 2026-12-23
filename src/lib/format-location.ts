// Dec 23, 2026 ("USA hobe all time not Usa"): country abbreviations a
// seller typed in any case ("Usa", "usa", "Uk") always display in capitals.
// Display-only; the stored value is not changed.
const ABBREVIATIONS = ["USA", "US", "UK", "UAE", "KSA", "EU"];
const RE = new RegExp(`\\b(${ABBREVIATIONS.join("|")})\\b`, "gi");

export function formatLocation(value: string): string {
  return value.replace(RE, (m) => m.toUpperCase());
}
