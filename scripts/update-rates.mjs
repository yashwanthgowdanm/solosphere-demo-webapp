// Saves the day's reference exchange rates (European Central Bank, via frankfurter.dev) to data/rates.json.
import { writeFile } from "node:fs/promises";
const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD", { signal: AbortSignal.timeout(20000) });
if (!res.ok) throw new Error("Rate service answered " + res.status);
const j = await res.json();
if (j.base !== "USD" || Object.keys(j.rates || {}).length < 20) throw new Error("Unexpected answer, keeping the old file");
await writeFile(new URL("../data/rates.json", import.meta.url), JSON.stringify({ base: j.base, date: j.date, source: "European Central Bank via frankfurter.dev", rates: j.rates }, null, 1) + "\n");
console.log("Saved rates for", j.date);
