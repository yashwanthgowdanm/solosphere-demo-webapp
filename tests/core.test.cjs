const test = require("node:test"), assert = require("node:assert");
const C = require("../js/core.js");
const fx = { base: "USD", rates: { EUR: 0.8, JPY: 160 } };
const trip = C.cleanTrip({ id: "abc", name: "Lisboa ✈", place: "Lisbon", start: "2027-02-27", days: 3, cur: "EUR", budget: { stay: 300, food: 90 }, spend: [{ cat: "food", amt: 40 }], items: [{ day: 0, time: "23:30", text: "Fado, late; show" }, { day: 2, text: "Tram 28" }, { day: 0, time: "09:00", text: "Coffee" }] });

test("converts through the base currency", () => {
  assert.equal(C.convert(80, "EUR", "USD", fx), 100);
  assert.equal(C.convert(80, "EUR", "JPY", fx), 16000);
  assert.equal(C.convert(1, "EUR", "XXX", fx), null);
});
test("adds days across months", () => assert.equal(C.addDays("2027-02-27", 2), "2027-03-01"));
test("sorts a day by time", () => assert.deepEqual(C.dayItems(trip, 0).map(i => i.text), ["Coffee", "Fado, late; show"]));
test("share link round-trips the plan but leaves money out", () => {
  const t = C.decodeTrip(C.encodeTrip(trip));
  assert.equal(t.name, "Lisboa ✈"); assert.equal(t.items.length, 3);
  assert.equal(t.budget.stay, 0); assert.equal(t.spend.length, 0);
});
test("bad share links are rejected", () => assert.equal(C.decodeTrip("%%%"), null));
test("hostile input is escaped and clamped", () => {
  assert.equal(C.esc("<img onerror=x>"), "&lt;img onerror=x&gt;");
  const t = C.cleanTrip({ id: '"><script>', days: 9999, items: [{ day: 99, time: "<b>", text: "x" }] });
  assert.match(t.id, /^[a-z0-9]+$/); assert.equal(t.days, 60); assert.equal(t.items[0].time, "");
});
test("calendar file handles late events and commas", () => {
  const s = C.toICS(trip, new Date("2027-01-01T00:00:00Z"));
  assert.match(s, /DTSTART:20270227T233000\r\nDTEND:20270228T003000/); assert.match(s, /Fado\\, late\\; show/);
  assert.match(s, /DTSTART;VALUE=DATE:20270301/);
});
test("budget totals", () => { const x = C.totals(trip); assert.equal(x.plan, 390); assert.equal(x.left, 350); assert.equal(x.perDay, 130); });
