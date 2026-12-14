// CleanQuote estimator wizard. ES module, no innerHTML with dynamic text.
import { searchAddress, reverseLookup } from "/js/geocode.js";
import { estimate, formatMoney, DEFAULTS } from "/js/estimate.js";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "text") n.textContent = v;
    else if (k === "class") n.className = v;
    else if (k === "dataset") Object.assign(n.dataset, v);
    else if (v === true) n.setAttribute(k, "");
    else if (v !== false && v != null) n.setAttribute(k, String(v));
  }
  for (const kid of kids) if (kid) n.append(kid);
  return n;
};
const clear = (n) => { while (n.firstChild) n.removeChild(n.firstChild); };

let rates = null;
let candidates = [];
let address = null;
let lastEstimate = null;

const ui = {
  form: $("address-form"), input: $("address-input"), status: $("address-status"),
  results: $("address-results"), selected: $("address-selected"), selectedLabel: $("address-selected-label"),
  notCovered: $("not-covered"), details: $("details-form"), result: $("estimate-result"),
  manual: $("manual-address"), manualForm: $("manual-form"), manualState: $("manual-state"), manualZip: $("manual-zip"),
};

function setStatus(msg) { ui.status.textContent = msg; }

function resetFrom(step) {
  if (step <= 1) {
    address = null;
    ui.selected.hidden = true;
    ui.notCovered.hidden = true;
    ui.details.hidden = true;
  }
  ui.result.hidden = true;
  lastEstimate = null;
}

function renderCandidates(list) {
  candidates = list;
  clear(ui.results);
  list.forEach((c, i) => {
    const btn = el("button", { type: "button", class: "address-option", dataset: { index: i }, text: c.label });
    ui.results.append(el("li", {}, btn));
  });
}

function chooseAddress(c) {
  resetFrom(1);
  clear(ui.results);
  address = c;
  if (!c.covered) {
    ui.notCovered.hidden = false;
    setStatus("SunshineQuotes covers US addresses only for now. No price is shown.");
    ui.notCovered.querySelector("a, button")?.focus?.();
    return;
  }
  ui.selectedLabel.textContent = c.label;
  ui.selected.hidden = false;
  ui.form.hidden = true;
  ui.manual.hidden = true;
  ui.details.hidden = false;
  setStatus("Address confirmed. Choose your home details.");
  ui.details.querySelector("input")?.focus();
}

function changeAddress() {
  resetFrom(1);
  ui.form.hidden = false;
  ui.input.focus();
  setStatus("");
}

async function doSearch(q) {
  resetFrom(1);
  clear(ui.results);
  ui.manual.hidden = true;
  setStatus("Searching…");
  try {
    const { candidates: list } = await searchAddress(q);
    if (!list.length) {
      setStatus("No matches. Check the spelling, or enter your US state and ZIP code instead.");
      ui.manual.hidden = false;
      ui.manual.open = true;
      return;
    }
    renderCandidates(list);
    setStatus(`${list.length} match${list.length === 1 ? "" : "es"}. Choose your address.`);
    ui.results.querySelector("button")?.focus();
  } catch (e) {
    const wait = e?.retryAfter ? ` Try again in ${e.retryAfter} seconds.` : "";
    setStatus(`Address search is unavailable right now.${wait} You can enter your US state and ZIP code instead.`);
    ui.manual.hidden = false;
    ui.manual.open = true;
  }
}

function manualAddress(state, zip) {
  return {
    label: `${state}, ${zip}`, lat: 0, lon: 0, countryCode: "us", state, locality: null,
    postcode: zip, precision: "area", covered: true,
  };
}

// ---- Details form, rendered from rates.json ----
function radioGroup(fieldset, name, items, selectedKey, describe) {
  items.forEach(([key, def]) => {
    const id = `${name}-${key}`;
    const input = el("input", { type: "radio", id, name, value: key, checked: key === selectedKey });
    const label = el("label", { for: id, class: "choice" }, el("span", { class: "choice-label", text: def.label }));
    const d = describe?.(def);
    if (d) label.append(el("span", { class: "field-hint", text: d }));
    fieldset.append(el("div", { class: "choice-row" }, input, label));
  });
}

function pct(n) { return `${Math.round(n * 100)}%`; }

function renderControls() {
  const typeSet = $("type-options");
  typeSet.append(el("legend", { class: "field-label", text: "Type of cleaning" }));
  radioGroup(typeSet, "type", Object.entries(rates.types), DEFAULTS.type, (d) => d.description);

  const condSet = $("condition-options");
  condSet.append(el("legend", { class: "field-label", text: "Home condition" }));
  radioGroup(condSet, "condition", Object.entries(rates.conditions), DEFAULTS.condition);

  const rooms = $("room-counters");
  for (const [key, r] of Object.entries(rates.rooms)) {
    const outId = `room-${key}-value`;
    const dec = el("button", { type: "button", class: "counter-dec btn btn-secondary", "aria-label": `Fewer ${r.label.toLowerCase()}`, text: "−" });
    const inc = el("button", { type: "button", class: "counter-inc btn btn-secondary", "aria-label": `More ${r.label.toLowerCase()}`, text: "+" });
    const out = el("output", { class: "counter-value", id: outId, "aria-live": "polite", text: String(r.default ?? 0) });
    out.dataset.max = String(r.max ?? 10);
    rooms.append(el("div", { class: "counter", dataset: { room: key } },
      el("span", { class: "counter-label", id: `room-${key}-label`, text: r.label }), dec, out, inc));
  }

  const areaInput = $("area-input");
  areaInput.min = rates.sqft.min; areaInput.max = rates.sqft.max;
  $("area-hint").textContent = `Optional, ${rates.sqft.min}–${rates.sqft.max} sq ft. Adds a per-square-foot line.`;

  const addSet = $("addon-options");
  addSet.append(el("legend", { class: "field-label", text: "Add-ons" }));
  for (const [key, a] of Object.entries(rates.addOns)) {
    const id = `addon-${key}`;
    const cb = el("input", { type: "checkbox", id, name: "addon", value: key });
    const price = a.perUnit ? `${formatMoney(a.price)} each` : formatMoney(a.price);
    const row = el("div", { class: "choice-row" }, cb,
      el("label", { for: id, class: "choice" }, el("span", { class: "choice-label", text: `${a.label} (${price})` })));
    if (a.perUnit) {
      const q = el("input", { type: "number", class: "addon-qty", id: `${id}-qty`, min: 1, max: a.max ?? 40, value: 1, inputmode: "numeric",
        "aria-label": `Number of ${a.unitLabel || "units"} for ${a.label}`, dataset: { addon: key }, disabled: true });
      row.append(q);
    }
    addSet.append(row);
  }

  const freqSet = $("frequency-options");
  freqSet.append(el("legend", { class: "field-label", text: "How often" }));
  radioGroup(freqSet, "frequency", Object.entries(rates.frequencies), DEFAULTS.frequency,
    (d) => (d.discount ? `${pct(d.discount)} off` : ""));
}

function readInput() {
  const fd = new FormData(ui.details);
  const roomsOut = {};
  document.querySelectorAll("#room-counters .counter").forEach((c) => {
    roomsOut[c.dataset.room] = Number(c.querySelector(".counter-value").textContent) || 0;
  });
  const area = Number(fd.get("areaSqFt"));
  const addOns = {};
  document.querySelectorAll('input[name="addon"]:checked').forEach((cb) => {
    const q = document.querySelector(`.addon-qty[data-addon="${cb.value}"]`);
    addOns[cb.value] = q ? Math.max(1, Number(q.value) || 1) : 1;
  });
  return {
    address, type: fd.get("type") || DEFAULTS.type, condition: fd.get("condition") || DEFAULTS.condition,
    rooms: roomsOut, areaSqFt: area > 0 ? area : null, addOns, frequency: fd.get("frequency") || DEFAULTS.frequency,
  };
}

function renderEstimate(est) {
  lastEstimate = est;
  if (est.status !== "ok") {
    ui.result.hidden = true;
    ui.notCovered.hidden = false;
    setStatus("SunshineQuotes covers US addresses only for now. No price is shown.");
    return;
  }
  $("result-title").textContent = "Your estimate";
  $("result-total").textContent = formatMoney(est.total);
  $("result-range").textContent = est.range ? `Likely range: ${formatMoney(est.range.low)} to ${formatMoney(est.range.high)}` : "";
  $("result-hours").textContent = est.crewHours != null ? `About ${est.crewHours} crew-hours` : "";
  const tbody = document.querySelector("#result-lines tbody");
  clear(tbody);
  est.lines.forEach((l) => {
    const th = el("th", { scope: "row", text: l.label });
    if (l.detail) th.append(el("span", { class: "field-hint line-detail", text: l.detail }));
    tbody.append(el("tr", {}, th, el("td", { class: "amount", text: formatMoney(l.amount) })));
  });
  const w = $("result-warnings");
  clear(w);
  est.warnings.forEach((m) => w.append(el("li", { text: m })));
  w.hidden = est.warnings.length === 0;
  $("result-validity").textContent = `This is an estimate, not a final price. Good for ${est.validityDays} days. The final price is confirmed after the cleaner reviews your details.`;
  ui.result.hidden = false;
  $("result-title").setAttribute("tabindex", "-1");
  $("result-title").focus();
  ui.result.scrollIntoView?.({ block: "start" });
}

function quoteText() {
  if (!lastEstimate || lastEstimate.status !== "ok") return "";
  const e = lastEstimate;
  const lines = e.lines.map((l) => `- ${l.label}: ${formatMoney(l.amount)}`).join("\n");
  return `SunshineQuotes estimate for ${address.label}\nTotal: ${formatMoney(e.total)} (range ${formatMoney(e.range.low)} to ${formatMoney(e.range.high)})\n${lines}\nThis is an estimate, not a final price. Valid ${e.validityDays} days.`;
}

async function shareQuote() {
  const text = quoteText();
  if (!text) return;
  const note = $("share-status");
  try {
    if (navigator.share) { await navigator.share({ title: "SunshineQuotes estimate", text }); note.textContent = "Shared."; return; }
    await navigator.clipboard.writeText(text);
    note.textContent = "Estimate copied. Paste it into a message or email to the cleaner.";
  } catch (e) {
    if (e?.name !== "AbortError") note.textContent = "Couldn't share or copy. Use Print to save a copy instead.";
  }
}

function bind() {
  ui.form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const q = ui.input.value.trim();
    if (q.length < 5) { setStatus("Enter at least 5 characters of your address."); ui.input.focus(); return; }
    doSearch(q);
  });
  ui.results.addEventListener("click", (ev) => {
    const b = ev.target.closest(".address-option");
    if (b) chooseAddress(candidates[Number(b.dataset.index)]);
  });
  $("address-change-btn").addEventListener("click", changeAddress);
  $("use-location-btn").addEventListener("click", () => {
    if (!navigator.geolocation) { setStatus("Location isn't available on this device. Type your address instead."); return; }
    setStatus("Finding your location…");
    navigator.geolocation.getCurrentPosition(async (pos) => {
      try {
        const { candidate } = await reverseLookup(pos.coords.latitude, pos.coords.longitude);
        if (!candidate) { setStatus("We couldn't match your location to an address. Type it instead."); return; }
        resetFrom(1);
        renderCandidates([candidate]);
        setStatus("Is this your address?");
        ui.results.querySelector("button")?.focus();
      } catch { setStatus("Location lookup is unavailable right now. Type your address instead."); }
    }, () => setStatus("Location permission was not granted. Type your address instead."), { timeout: 10000 });
  });
  ui.manualForm.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const state = ui.manualState.value;
    const zip = ui.manualZip.value.trim();
    if (!state) { setStatus("Choose a state."); ui.manualState.focus(); return; }
    if (!/^\d{5}$/.test(zip)) { setStatus("Enter a 5-digit ZIP code."); ui.manualZip.focus(); return; }
    chooseAddress(manualAddress(state, zip));
  });

  $("room-counters").addEventListener("click", (ev) => {
    const b = ev.target.closest("button");
    if (!b) return;
    const out = b.parentElement.querySelector(".counter-value");
    const max = Number(out.dataset.max) || 10;
    let v = Number(out.textContent) || 0;
    v = b.classList.contains("counter-inc") ? Math.min(max, v + 1) : Math.max(0, v - 1);
    out.textContent = String(v);
  });
  $("addon-options").addEventListener("change", (ev) => {
    const cb = ev.target.closest('input[name="addon"]');
    const q = cb && document.querySelector(`.addon-qty[data-addon="${cb.value}"]`);
    if (q) q.disabled = !cb.checked;
  });
  ui.details.addEventListener("submit", (ev) => {
    ev.preventDefault();
    renderEstimate(estimate(readInput(), rates));
  });
  $("share-quote-btn").addEventListener("click", shareQuote);
  $("print-quote-btn").addEventListener("click", () => window.print());
  $("start-over-btn").addEventListener("click", () => {
    resetFrom(1);
    ui.details.reset();
    ui.input.value = "";
    clear(ui.results);
    $("share-status").textContent = "";
    changeAddress();
  });
}

async function init() {
  bind();
  try {
    const res = await fetch("/data/rates.json");
    if (!res.ok) throw new Error("rates");
    rates = await res.json();
  } catch {
    setStatus("Pricing data couldn't be loaded. Check your connection and reload.");
    ui.form.querySelectorAll("button, input").forEach((n) => { n.disabled = true; });
    return;
  }
  ui.manualState.append(...US_STATES.map(([abbr, name]) => el("option", { value: abbr, text: `${name} (${abbr})` })));
  renderControls();
}

const US_STATES = [["AL","Alabama"],["AK","Alaska"],["AZ","Arizona"],["AR","Arkansas"],["CA","California"],["CO","Colorado"],["CT","Connecticut"],["DE","Delaware"],["DC","District of Columbia"],["FL","Florida"],["GA","Georgia"],["HI","Hawaii"],["ID","Idaho"],["IL","Illinois"],["IN","Indiana"],["IA","Iowa"],["KS","Kansas"],["KY","Kentucky"],["LA","Louisiana"],["ME","Maine"],["MD","Maryland"],["MA","Massachusetts"],["MI","Michigan"],["MN","Minnesota"],["MS","Mississippi"],["MO","Missouri"],["MT","Montana"],["NE","Nebraska"],["NV","Nevada"],["NH","New Hampshire"],["NJ","New Jersey"],["NM","New Mexico"],["NY","New York"],["NC","North Carolina"],["ND","North Dakota"],["OH","Ohio"],["OK","Oklahoma"],["OR","Oregon"],["PA","Pennsylvania"],["RI","Rhode Island"],["SC","South Carolina"],["SD","South Dakota"],["TN","Tennessee"],["TX","Texas"],["UT","Utah"],["VT","Vermont"],["VA","Virginia"],["WA","Washington"],["WV","West Virginia"],["WI","Wisconsin"],["WY","Wyoming"]];

init();
