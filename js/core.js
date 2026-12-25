/* Pure helpers: no page access, so they can be tested with Node. */
(function (root) {
  "use strict";
  const DAY = 86400000;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s || "") && !isNaN(Date.parse(s + "T00:00:00Z"));
  const addDays = (d, n) => new Date(Date.parse(d + "T00:00:00Z") + n * DAY).toISOString().slice(0, 10);
  const uid = () => Math.random().toString(36).slice(2, 9);
  const num = v => { const n = Number(v); return isFinite(n) && n > 0 ? n : 0; };

  /* rates: {base:"USD", rates:{EUR:0.9,...}}. Returns null when a currency is unknown. */
  function convert(amount, from, to, fx) {
    if (from === to) return amount;
    if (!fx || !fx.rates) return null;
    const r = c => (c === fx.base ? 1 : fx.rates[c]);
    if (!r(from) || !r(to)) return null;
    return amount / r(from) * r(to);
  }

  /* Forces any object (saved, shared or imported) into a safe, known trip shape. */
  function cleanTrip(t) {
    t = t && typeof t === "object" ? t : {};
    const str = (v, n) => String(v == null ? "" : v).slice(0, n);
    const len = Math.min(60, Math.max(1, Math.round(Number(t.days)) || 3));
    return {
      id: /^[a-z0-9]{1,20}$/.test(t.id || "") ? t.id : uid(),
      name: str(t.name, 80) || "My trip", place: str(t.place, 60),
      lat: isFinite(t.lat) && t.lat !== null && t.lat !== "" ? Number(t.lat) : null, lon: isFinite(t.lon) && t.lon !== null && t.lon !== "" ? Number(t.lon) : null,
      cur: /^[A-Z]{3}$/.test(t.cur || "") ? t.cur : "USD",
      start: isDate(t.start) ? t.start : new Date().toISOString().slice(0, 10), days: len,
      items: (Array.isArray(t.items) ? t.items : []).slice(0, 300).map(i => ({
        id: uid(), day: Math.min(len - 1, Math.max(0, Math.round(Number(i && i.day)) || 0)),
        time: /^([01]\d|2[0-3]):[0-5]\d$/.test((i && i.time) || "") ? i.time : "", text: str(i && i.text, 160), done: !!(i && i.done)
      })).filter(i => i.text),
      budget: Object.fromEntries(["stay", "food", "transport", "activities", "other"].map(k => [k, num(t.budget && t.budget[k])])),
      spend: (Array.isArray(t.spend) ? t.spend : []).slice(0, 500).map(s => ({ id: uid(), cat: ["stay", "food", "transport", "activities", "other"].includes(s && s.cat) ? s.cat : "other", amt: num(s && s.amt), note: str(s && s.note, 80) })).filter(s => s.amt)
    };
  }
  const dayItems = (t, d) => t.items.filter(i => i.day === d).sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));

  /* Share link: itinerary only. Budget and spending are private, so they are never included. */
  function encodeTrip(t) {
    const o = { n: t.name, p: t.place, a: t.lat, o: t.lon, c: t.cur, s: t.start, d: t.days, i: t.items.map(i => [i.day, i.time, i.text]) };
    const bytes = new TextEncoder().encode(JSON.stringify(o));
    let s = ""; bytes.forEach(b => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function decodeTrip(code) {
    try {
      const bin = atob(code.replace(/-/g, "+").replace(/_/g, "/"));
      const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))));
      return cleanTrip({ name: o.n, place: o.p, lat: o.a, lon: o.o, cur: o.c, start: o.s, days: o.d, items: (o.i || []).map(x => ({ day: x[0], time: x[1], text: x[2] })) });
    } catch (e) { return null; }
  }

  const icsText = s => String(s).replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");
  function toICS(t, stamp) {
    const d8 = d => d.replace(/-/g, ""), out = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//SoloSphere//Trip//EN"];
    const st = (stamp || new Date()).toISOString().replace(/[-:]|\.\d{3}/g, "");
    t.items.forEach((i, n) => {
      const day = addDays(t.start, i.day);
      out.push("BEGIN:VEVENT", `UID:${t.id}-${n}@solosphere`, `DTSTAMP:${st}`);
      if (i.time) {
        const [h, m] = i.time.split(":").map(Number), end = h * 60 + m + 60, over = end >= 1440;
        const e = end % 1440, p = x => String(x).padStart(2, "0");
        out.push(`DTSTART:${d8(day)}T${p(h)}${p(m)}00`, `DTEND:${d8(over ? addDays(day, 1) : day)}T${p(Math.floor(e / 60))}${p(e % 60)}00`);
      } else out.push(`DTSTART;VALUE=DATE:${d8(day)}`, `DTEND;VALUE=DATE:${d8(addDays(day, 1))}`);
      out.push(`SUMMARY:${icsText(i.text)}`, `LOCATION:${icsText(t.place)}`, "END:VEVENT");
    });
    out.push("END:VCALENDAR");
    return out.join("\r\n");
  }
  function totals(t) {
    const cats = ["stay", "food", "transport", "activities", "other"], by = {};
    cats.forEach(c => { by[c] = { plan: t.budget[c] || 0, spent: t.spend.filter(s => s.cat === c).reduce((a, s) => a + s.amt, 0) }; });
    const plan = cats.reduce((a, c) => a + by[c].plan, 0), spent = cats.reduce((a, c) => a + by[c].spent, 0);
    return { by, plan, spent, left: plan - spent, perDay: plan / t.days };
  }
  const api = { DAY, esc, isDate, addDays, uid, convert, cleanTrip, dayItems, encodeTrip, decodeTrip, toICS, totals };
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.Solo = api;
})(typeof window !== "undefined" ? window : this);
