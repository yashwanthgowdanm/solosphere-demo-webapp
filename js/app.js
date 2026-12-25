(function () {
  "use strict";
  const C = window.Solo, PLACES = window.SOLO_DATA, esc = C.esc;
  const $ = (s, r) => (r || document).querySelector(s), main = $("#main");
  const CATS = { stay: "Stay", food: "Food", transport: "Transport", activities: "Activities", other: "Other" };
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { toast("This browser won't let the site save. Your changes last until you close the tab."); } };
  let trips = load("solo.trips", []).map(C.cleanTrip), current = load("solo.current", null), home = load("solo.home", "USD");
  let checks = load("solo.checks", {}), fx = null, map = null, filter = { q: "", region: "", vibe: "", max: "" }, custom = null;

  /* Bring over notes from the first version of the site. */
  const old = load("planner.todos", null);
  if (old && old.length && !trips.length) {
    trips = [C.cleanTrip({ name: "My first trip", days: 1, items: old.map(text => ({ day: 0, text })) })]; current = trips[0].id;
    save("solo.trips", trips); save("solo.current", current); try { localStorage.removeItem("planner.todos"); } catch (e) {}
  }
  const persist = () => { save("solo.trips", trips); save("solo.current", current); };
  const trip = () => trips.find(t => t.id === current) || trips[0] || null;
  function toast(m) { const t = $("#toast"); t.textContent = m; clearTimeout(toast.t); toast.t = setTimeout(() => { t.textContent = ""; }, 3500); }
  const money = (n, cur) => { try { return new Intl.NumberFormat("en", { style: "currency", currency: cur, maximumFractionDigits: 0 }).format(n); } catch (e) { return Math.round(n) + " " + cur; } };
  const inHome = (n, cur) => { const v = C.convert(n, cur, home, fx); return v == null ? money(n, cur) : money(v, home); };
  const nice = d => new Date(d + "T12:00:00").toLocaleDateString("en", { weekday: "short", month: "short", day: "numeric" });
  const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  const placeOf = t => t && PLACES.find(p => p.name === t.place);
  const curList = () => ["USD"].concat(Object.keys(fx ? fx.rates : { EUR: 1, GBP: 1, INR: 1, JPY: 1 })).sort();
  const options = (list, sel) => list.map(o => { const [v, l] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(v)}"${v === sel ? " selected" : ""}>${esc(l)}</option>`; }).join("");
  async function getJSON(url) { const r = await fetch(url, { signal: AbortSignal.timeout ? AbortSignal.timeout(12000) : undefined }); if (!r.ok) throw new Error(r.status); return r.json(); }

  /* ---------- Explore ---------- */
  function matches() {
    const q = filter.q.trim().toLowerCase();
    return PLACES.filter(p => (!q || (p.name + " " + p.country + " " + p.why).toLowerCase().includes(q)) && (!filter.region || p.region === filter.region) && (!filter.vibe || p.vibes.includes(filter.vibe)) && (!filter.max || p.day <= +filter.max));
  }
  function explore() {
    main.innerHTML = `<div class="lead"><h1>Where to, just you?</h1><p>${PLACES.length} places that work well alone, with a rough daily cost and why a solo traveller would like them.</p></div>
    <form class="filters" id="f"><label>Search a place<input id="q" type="search" value="${esc(filter.q)}" placeholder="Kyoto, coast, museums"></label>
      <label>Region<select id="region">${options([["", "Anywhere"], "Africa", "Americas", "Asia", "Europe", "Oceania"], filter.region)}</select></label>
      <label>Good for<select id="vibe">${options([["", "Anything"], ["city", "City life"], ["culture", "Culture"], ["food", "Food"], ["nature", "Nature"], ["coast", "Coast"]], filter.vibe)}</select></label>
      <label>Daily cost<select id="max">${options([["", "Any"], ["50", "Up to " + inHome(50, "USD")], ["100", "Up to " + inHome(100, "USD")], ["150", "Up to " + inHome(150, "USD")]], filter.max)}</select></label></form>
    <div id="map" role="region" aria-label="Map of destinations"></div><div id="list"></div>`;
    const draw = () => {
      const m = matches();
      $("#list").innerHTML = m.length ? `<div class="places">${m.map(p => `<a class="place" href="#place/${p.id}"><div><h3>${esc(p.name)}</h3><span class="c">${esc(p.country)}</span></div><p>${esc(p.why)}</p><div class="foot"><span><b>${inHome(p.day, "USD")}</b> a day</span><span>${esc(p.best)}</span></div></a>`).join("")}</div>`
        : `<div class="empty"><h3>Not in our list yet</h3><p>${filter.q ? "Look it up anywhere in the world and plan it the same way." : "Try a wider filter."}</p>${filter.q ? `<button class="btn go" id="lookup">Find “${esc(filter.q)}”</button>` : ""}</div>`;
      if ($("#lookup")) $("#lookup").onclick = lookup;
      drawMap(m);
    };
    $("#f").oninput = () => { filter = { q: $("#q").value, region: $("#region").value, vibe: $("#vibe").value, max: $("#max").value }; draw(); };
    $("#f").onsubmit = e => { e.preventDefault(); if (!matches().length && filter.q) lookup(); };
    draw();
  }
  function drawMap(list) {
    if (!window.L || !$("#map")) return;
    if (!map || map.getContainer() !== $("#map")) {
      if (map) map.remove();
      map = L.map("map", { scrollWheelZoom: false, worldCopyJump: true, zoomAnimation: false, fadeAnimation: false });
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' }).addTo(map);
      map.pins = L.layerGroup().addTo(map); map.setView([25, 10], 2);
    }
    map.pins.clearLayers();
    list.forEach(p => L.circleMarker([p.lat, p.lon], { radius: 8, color: "#10233f", weight: 2, fillColor: "#ffcf33", fillOpacity: 1 }).bindPopup(`<a href="#place/${esc(p.id)}">${esc(p.name)}</a>`).addTo(map.pins));
    if (list.length) map.fitBounds(L.latLngBounds(list.map(p => [p.lat, p.lon])).pad(.15), { maxZoom: 11, animate: false });
  }
  async function lookup() {
    const b = $("#lookup"); if (b) { b.disabled = true; b.textContent = "Looking…"; }
    try {
      const j = await getJSON("https://geocoding-api.open-meteo.com/v1/search?count=1&language=en&name=" + encodeURIComponent(filter.q.trim()));
      const r = j.results && j.results[0]; if (!r) { toast("No place found with that name. Check the spelling."); explore(); return; }
      custom = { id: "custom", name: r.name, country: r.country || "", lat: r.latitude, lon: r.longitude, cur: "USD", day: null, vibes: [] };
      location.hash = "#place/custom";
    } catch (e) { toast("Couldn't search right now. Check your connection."); explore(); }
  }

  /* ---------- Place ---------- */
  const SKY = c => c === 0 ? "Clear" : c <= 2 ? "Partly sunny" : c === 3 ? "Cloudy" : c <= 48 ? "Fog" : c <= 57 ? "Drizzle" : c <= 67 ? "Rain" : c <= 77 ? "Snow" : c <= 82 ? "Showers" : c <= 86 ? "Snow" : "Storms";
  const usesF = () => home === "USD";
  const deg = c => Math.round(usesF() ? c * 9 / 5 + 32 : c) + "°";
  function place(id) {
    const p = id === "custom" ? custom : PLACES.find(x => x.id === id);
    if (!p) { location.hash = "#explore"; return; }
    const t = trip();
    main.innerHTML = `<div class="lead"><a href="#explore">All places</a><h1>${esc(p.name)}</h1><p>${esc(p.country)}${p.why ? ". " + esc(p.why) : ""}</p>
      <div class="row"><button class="btn go" id="start">Plan a trip here</button>${p.best ? `<span>Best months: <b class="n">${esc(p.best)}</b></span>` : ""}</div></div>
    ${p.police ? `<div class="sign"><div>Police<a href="tel:${p.police}"><b>${p.police}</b></a></div><div>Medical emergency<a href="tel:${p.medical}"><b>${p.medical}</b></a></div><div>Daily cost, roughly<b>${inHome(p.day, "USD")}</b></div></div>` : ""}
    <div class="two"><section class="panel"><h2>Sights nearby</h2><div id="sights" class="sights"><p class="mute">Loading…</p></div></section>
    <div class="stack"><section class="panel"><h2>Next 7 days</h2><div id="wx"><p class="mute">Loading…</p></div></section><div id="map" role="region" aria-label="Map of ${esc(p.name)}"></div></div></div>`;
    $("#start").onclick = () => {
      const n = C.cleanTrip({ name: p.name, place: p.name, lat: p.lat, lon: p.lon, cur: p.cur, start: C.addDays(today(), 30), days: 4 });
      if (p.day) { const d = (C.convert(p.day, "USD", p.cur, fx) || 0) * n.days; n.budget = { stay: Math.round(d * .45), food: Math.round(d * .27), transport: Math.round(d * .1), activities: Math.round(d * .13), other: Math.round(d * .05) }; }
      trips.push(n); current = n.id; persist(); location.hash = "#planner"; toast("Trip created. Set your dates.");
    };
    drawMap([p]); if (map) map.setView([p.lat, p.lon], 12, { animate: false });
    getJSON(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto`).then(j => {
      const d = j.daily; if (!$("#wx")) return;
      $("#wx").innerHTML = `<div class="wx">${d.time.map((x, i) => `<div><b class="n">${new Date(x + "T12:00:00").toLocaleDateString("en", { weekday: "short" })}</b><span>${SKY(d.weather_code[i])}</span><span class="n">${deg(d.temperature_2m_max[i])} / ${deg(d.temperature_2m_min[i])}</span><span class="mute">${d.precipitation_probability_max[i] ?? 0}% rain</span></div>`).join("")}</div><p class="mute">In °${usesF() ? "F" : "C"}. Weather by <a href="https://open-meteo.com/">Open-Meteo</a>.</p>`;
    }).catch(() => { if ($("#wx")) $("#wx").innerHTML = `<p>The forecast didn't load. Try again when you're online.</p>`; });
    const q = new URLSearchParams({ action: "query", format: "json", origin: "*", generator: "geosearch", ggscoord: p.lat + "|" + p.lon, ggsradius: 5000, ggslimit: 40, prop: "pageimages|description", piprop: "thumbnail", pithumbsize: 200, pilimit: 40 });
    getJSON("https://en.wikipedia.org/w/api.php?" + q).then(j => {
      const box = $("#sights"); if (!box) return;
      const keep = /museum|temple|shrine|church|cathedral|park|garden|palace|castle|market|square|bridge|monument|tower|gallery|beach|fort|mosque|basilica|theat|opera|library|zoo|aquarium|viewpoint|hill|mountain|lake|landmark|historic|building|street/i;
      const all = Object.values(j.query ? j.query.pages : {}).filter(x => x.thumbnail && !/siege|battle|rebellion|massacre|murder|assassination|bombing|attack|incident|earthquake|disaster|riot|\bwar\b|election|company|dynasty|emirate/i.test(x.title + " " + (x.description || "")));
      const list = all.filter(x => keep.test((x.description || "") + " " + x.title)).concat(all.filter(x => !keep.test((x.description || "") + " " + x.title))).slice(0, 8);
      box.innerHTML = list.length ? list.map((x, i) => `<div class="sight"><img src="${esc(x.thumbnail.source)}" alt="" loading="lazy"><div><a href="https://en.wikipedia.org/?curid=${+x.pageid}" target="_blank" rel="noopener">${esc(x.title)}</a><div class="mute">${esc(x.description || "")}</div></div>${t && t.place === p.name ? `<button class="btn" data-i="${i}" aria-label="Add ${esc(x.title)} to trip">Add</button>` : ""}</div>`).join("") + `<p class="mute">From Wikipedia. ${t && t.place === p.name ? "Adding puts it on day 1; move it in the planner." : "Start a trip here to add these to your plan."}</p>` : "<p>No nearby articles found.</p>";
      box.onclick = e => { const b = e.target.closest("[data-i]"); if (!b) return; t.items.push({ id: C.uid(), day: 0, time: "", text: list[+b.dataset.i].title.slice(0, 160), done: false }); persist(); b.disabled = true; b.textContent = "Added"; };
    }).catch(() => { if ($("#sights")) $("#sights").innerHTML = "<p>Sights didn't load. Try again when you're online.</p>"; });
  }

  /* ---------- Shared trip header ---------- */
  const noTrip = what => `<div class="empty"><h2>No trip yet</h2><p>${what}</p><div class="row"><a class="btn go" href="#explore">Pick a place</a><button class="btn" id="blank">Start a blank trip</button></div></div>`;
  const wireBlank = () => { if ($("#blank")) $("#blank").onclick = () => { const n = C.cleanTrip({ name: "My trip", start: C.addDays(today(), 14) }); trips.push(n); current = n.id; persist(); render(); }; };
  const picker = t => trips.length > 1 ? `<label class="noprint" style="max-width:320px">Trip<select id="pick">${options(trips.map(x => [x.id, x.name]), t.id)}</select></label>` : "";
  const wirePicker = () => { if ($("#pick")) $("#pick").onchange = e => { current = e.target.value; persist(); render(); }; };

  /* ---------- Planner ---------- */
  function planner() {
    const t = trip();
    if (!t) { main.innerHTML = `<h1>Planner</h1>` + noTrip("Pick a place, or start with a blank plan and fill it in."); wireBlank(); return; }
    main.innerHTML = `<div class="row between"><div class="lead"><h1>${esc(t.name)}</h1><p>${nice(t.start)} to ${nice(C.addDays(t.start, t.days - 1))}${t.place ? ", " + esc(t.place) : ""}</p></div>${picker(t)}</div>
    <div class="two"><section class="panel" id="days">${Array.from({ length: t.days }, (_, d) => `<div class="day"><h2>Day ${d + 1} <span class="mute">${nice(C.addDays(t.start, d))}</span></h2>
      ${C.dayItems(t, d).map(i => `<div class="item${i.done ? " done" : ""}"><input type="checkbox" data-done="${i.id}" aria-label="Done: ${esc(i.text)}"${i.done ? " checked" : ""}><span class="n">${i.time || "Any"}</span><span>${esc(i.text)}</span>${t.days > 1 ? `<select class="noprint" data-move="${i.id}" aria-label="Move ${esc(i.text)}">${options(Array.from({ length: t.days }, (_, k) => [String(k), "Day " + (k + 1)]), String(d))}</select>` : "<span></span>"}<button class="x noprint" data-del="${i.id}" aria-label="Remove ${esc(i.text)}">Remove</button></div>`).join("")}
      <form class="add noprint" data-day="${d}"><input type="time" name="time" aria-label="Time, optional"><input name="text" maxlength="160" required placeholder="Add a plan" aria-label="Plan for day ${d + 1}"><button class="btn">Add</button></form></div>`).join("")}</section>
    <aside class="stack noprint"><form class="panel" id="det"><h2>Trip details</h2><label>Name<input id="tn" maxlength="80" value="${esc(t.name)}"></label><label>First day<input id="ts" type="date" value="${t.start}"></label><label>Days<input id="td" type="number" min="1" max="60" value="${t.days}"></label><button class="btn go">Save details</button></form>
    <section class="panel"><h2>Take it with you</h2><button class="btn" id="ics">Add to calendar (.ics)</button><button class="btn" id="share">Share plan by link</button><button class="btn" id="print">Print</button><p class="mute">The link holds the plan itself, so anyone who has it can read it. Your budget is never included.</p></section>
    <button class="x" id="kill">Delete this trip</button></aside></div>`;
    wirePicker();
    main.querySelectorAll("form[data-day]").forEach(f => { f.onsubmit = e => { e.preventDefault(); const text = f.text.value.trim(); if (!text) return; t.items.push({ id: C.uid(), day: +f.dataset.day, time: f.time.value, text, done: false }); persist(); planner(); $(`form[data-day="${f.dataset.day}"] [name=text]`).focus(); }; });
    $("#days").onchange = e => { const k = e.target.dataset, i = t.items.find(x => x.id === (k.done || k.move)); if (!i) return; if (k.done) i.done = e.target.checked; else i.day = +e.target.value; persist(); planner(); };
    $("#days").onclick = e => { const id = e.target.dataset.del; if (!id) return; t.items = t.items.filter(i => i.id !== id); persist(); planner(); };
    $("#det").onsubmit = e => { e.preventDefault(); t.name = $("#tn").value.trim() || t.name; if (C.isDate($("#ts").value)) t.start = $("#ts").value; t.days = Math.min(60, Math.max(1, Math.round(+$("#td").value) || t.days)); t.items.forEach(i => { i.day = Math.min(i.day, t.days - 1); }); persist(); planner(); toast("Saved"); };
    $("#ics").onclick = () => { if (!t.items.length) { toast("Add at least one plan first."); return; } const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([C.toICS(t)], { type: "text/calendar" })); a.download = "solosphere-trip.ics"; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); };
    $("#share").onclick = async () => { const url = location.href.split("#")[0] + "#trip/" + C.encodeTrip(t); try { if (navigator.share && matchMedia("(pointer:coarse)").matches) await navigator.share({ title: t.name, url }); else { await navigator.clipboard.writeText(url); toast("Link copied"); } } catch (e) { if (e.name !== "AbortError") prompt("Copy this link", url); } };
    $("#print").onclick = () => window.print();
    $("#kill").onclick = () => { if (!confirm(`Delete “${t.name}” and its budget?`)) return; trips = trips.filter(x => x !== t); current = trips[0] ? trips[0].id : null; persist(); planner(); };
  }
  function shared(code) {
    const t = C.decodeTrip(code);
    if (!t) { main.innerHTML = `<div class="empty"><h1>This link is incomplete</h1><p>Ask for it again, making sure the whole link is copied.</p><a class="btn" href="#explore">Explore places</a></div>`; return; }
    main.innerHTML = `<div class="lead"><h1>${esc(t.name)}</h1><p>Shared with you. ${nice(t.start)} to ${nice(C.addDays(t.start, t.days - 1))}${t.place ? ", " + esc(t.place) : ""}</p><div class="row"><button class="btn go" id="keep">Save a copy</button></div></div>
    <section class="panel">${Array.from({ length: t.days }, (_, d) => { const l = C.dayItems(t, d); return l.length ? `<div class="day"><h2>Day ${d + 1} <span class="mute">${nice(C.addDays(t.start, d))}</span></h2>${l.map(i => `<p><span class="n">${i.time || "Any time"}</span> ${esc(i.text)}</p>`).join("")}</div>` : ""; }).join("") || "<p>Nothing planned yet.</p>"}</section>`;
    $("#keep").onclick = () => { trips.push(t); current = t.id; persist(); location.hash = "#planner"; };
  }

  /* ---------- Budget ---------- */
  function budget() {
    const t = trip();
    if (!t) { main.innerHTML = `<h1>Budget</h1>` + noTrip("A budget belongs to a trip. Create one first."); wireBlank(); return; }
    const x = C.totals(t), pct = x.plan ? x.spent / x.plan * 100 : 0, same = t.cur === home;
    main.innerHTML = `<div class="row between"><div class="lead"><h1>${esc(t.name)} budget</h1><p>${x.plan ? (x.left >= 0 ? `<b class="n">${money(x.left, t.cur)}</b> left of ${money(x.plan, t.cur)}` : `<b class="n" style="color:var(--bad)">${money(-x.left, t.cur)}</b> over your ${money(x.plan, t.cur)} plan`) + (same ? "" : `, about ${inHome(Math.abs(x.left), t.cur)}`) : "Set a plan for each category to start."}</p></div>${picker(t)}</div>
    <div class="bar${pct > 100 ? " over" : ""}" role="img" aria-label="${Math.round(pct)}% of budget spent"><i style="width:${Math.min(100, pct)}%"></i></div>
    <div class="two"><section class="panel"><h2>Plan by category</h2><table><thead><tr><th>Category</th><th class="r">Plan (${t.cur})</th><th class="r">Spent</th><th class="r">Left</th></tr></thead><tbody>${Object.keys(CATS).map(k => { const c = x.by[k], l = c.plan - c.spent; return `<tr><td>${CATS[k]}</td><td class="r"><input type="number" min="0" data-cat="${k}" value="${c.plan || ""}" aria-label="${CATS[k]} plan"></td><td class="r">${money(c.spent, t.cur)}</td><td class="r"${l < 0 ? ' style="color:var(--bad)"' : ""}>${money(l, t.cur)}</td></tr>`; }).join("")}</tbody></table><p class="mute">That is ${money(x.perDay, t.cur)} a day${same ? "" : `, about ${inHome(x.perDay, t.cur)}`}.</p></section>
    <aside class="stack"><form class="panel" id="sp"><h2>Log spending</h2><label>Amount<input name="amt" type="number" min="0.01" step="0.01" required></label><label>Paid in<select name="cur">${options(curList(), t.cur)}</select></label><label>Category<select name="cat">${options(Object.entries(CATS), "food")}</select></label><label>Note<input name="note" maxlength="80" placeholder="Optional"></label><button class="btn go">Add</button></form>
    <section class="panel"><h2>Currencies</h2><label>Trip currency<select id="tc">${options(curList(), t.cur)}</select></label><label>Home currency<select id="hc">${options(curList(), home)}</select></label><p class="mute">${fx ? `Reference rates from ${nice(fx.date)}, ${fx.date.slice(0, 4)} (European Central Bank). Cards and cash desks charge a bit more.` : "Rates didn't load, so amounts stay in the trip currency."}</p></section></aside></div>
    ${t.spend.length ? `<section class="panel"><h2>Spending log</h2><table id="log"><tbody>${t.spend.slice().reverse().map(s => `<tr><td>${CATS[s.cat]}</td><td>${esc(s.note)}</td><td class="r">${money(s.amt, t.cur)}</td><td class="r"><button class="x" data-rm="${s.id}" aria-label="Remove ${CATS[s.cat]} ${money(s.amt, t.cur)}">Remove</button></td></tr>`).join("")}</tbody></table></section>` : ""}`;
    wirePicker();
    main.querySelectorAll("[data-cat]").forEach(i => { i.onchange = () => { t.budget[i.dataset.cat] = Math.max(0, +i.value || 0); persist(); budget(); }; });
    $("#sp").onsubmit = e => { e.preventDefault(); const f = e.target, a = C.convert(+f.amt.value, f.cur.value, t.cur, fx); if (a == null) { toast("No rate for that currency. Enter it in " + t.cur + "."); return; } t.spend.push({ id: C.uid(), cat: f.cat.value, amt: Math.round(a * 100) / 100, note: f.note.value.trim() }); persist(); budget(); };
    $("#tc").onchange = e => { const to = e.target.value, k = C.convert(1, t.cur, to, fx); if (k == null) return; Object.keys(t.budget).forEach(c => { t.budget[c] = Math.round(t.budget[c] * k); }); t.spend.forEach(s => { s.amt = Math.round(s.amt * k * 100) / 100; }); t.cur = to; persist(); budget(); };
    $("#hc").onchange = e => { home = e.target.value; save("solo.home", home); budget(); };
    if ($("#log")) $("#log").onclick = e => { const id = e.target.dataset.rm; if (!id) return; t.spend = t.spend.filter(s => s.id !== id); persist(); budget(); };
  }

  /* ---------- Safety ---------- */
  const LIST = [["share", "Send my plan to someone I trust"], ["checkin", "Agree on check-in times, and what they do if I miss one"], ["copies", "Keep photos of passport, visa and insurance offline"], ["insurance", "Buy travel insurance and save the claims number"], ["embassy", "Save my embassy's address and phone number"], ["money", "Split cards and cash between two bags"], ["map", "Download an offline map of the area"], ["arrival", "Plan the ride from the airport, especially after dark"], ["meds", "Pack medication with its prescription"]];
  function safety() {
    const t = trip(), p = placeOf(t), key = t ? t.id : "any", done = checks[key] || {};
    main.innerHTML = `<div class="lead"><h1>Stay reachable</h1><p>Numbers to save and a short list to finish before you leave${t ? " for " + esc(t.name) : ""}.</p></div>
    ${p ? `<div class="sign"><div>Police in ${esc(p.country)}<a href="tel:${p.police}"><b>${p.police}</b></a></div><div>Medical emergency<a href="tel:${p.medical}"><b>${p.medical}</b></a></div></div>` : ""}
    <div class="two"><section class="panel"><h2>Before you go</h2><div id="ck">${LIST.map(([k, l]) => `<label class="check"><input type="checkbox" data-k="${k}"${done[k] ? " checked" : ""}>${l}</label>`).join("")}</div></section>
    <aside class="stack"><section class="panel"><h2>While you are there</h2><p>Leave early if a place or person feels wrong. You don't owe anyone an explanation.</p><p>Tell someone where you are going before a hike, a night out or a long ride.</p><p>Keep your own drink, your own key and enough battery to get home.</p></section></aside></div>
    <section class="panel"><h2>Emergency numbers by country</h2><div style="overflow-x:auto"><table><thead><tr><th>Country</th><th>Police</th><th>Medical</th></tr></thead><tbody>${[...new Map(PLACES.map(x => [x.country, x])).values()].sort((a, b) => a.country.localeCompare(b.country)).map(x => `<tr><td>${esc(x.country)}</td><td><a href="tel:${x.police}">${x.police}</a></td><td><a href="tel:${x.medical}">${x.medical}</a></td></tr>`).join("")}</tbody></table></div><p class="mute">Numbers can change. Confirm them with your hotel or your government's travel advice when you arrive.</p></section>`;
    $("#ck").onchange = e => { checks[key] = Object.assign({}, checks[key], { [e.target.dataset.k]: e.target.checked }); save("solo.checks", checks); };
  }
  function about() {
    main.innerHTML = `<div class="lead"><h1>About SoloSphere</h1><p>A trip planner for people travelling alone, built by Yashwanth Gowda. It has no accounts and no server: your trips are saved in this browser only.</p></div>
    <section class="panel"><h2>Where the data comes from</h2><p>Exchange rates are saved to this site every weekday by a scheduled GitHub job, using European Central Bank reference rates.</p><p>Weather and place search come live from Open-Meteo, sights from Wikipedia and maps from OpenStreetMap. Those services receive the place you are viewing.</p><p>Daily costs and place notes are handwritten estimates.</p><p><a href="https://github.com/yashwanthgowdanm/solosphere-demo-webapp">Source code on GitHub</a></p></section>`;
  }

  function render() {
    const h = location.hash.slice(1), i = h.indexOf("/"), view = i < 0 ? h : h.slice(0, i), arg = i < 0 ? "" : h.slice(i + 1);
    if (h === "main") return;
    if (map) { map.remove(); map = null; }
    const V = { explore, planner, budget, safety, about, place: () => place(arg), trip: () => shared(arg) };
    (V[view] || explore)();
    const on = { place: "explore", trip: "planner" }[view] || (V[view] ? view : "explore");
    document.querySelectorAll("#nav a").forEach(a => { if (a.hash === "#" + on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
  }
  window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
  render();
  getJSON("data/rates.json").then(j => { fx = j; if (!document.activeElement || !main.contains(document.activeElement)) render(); }).catch(() => {});
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
})();
