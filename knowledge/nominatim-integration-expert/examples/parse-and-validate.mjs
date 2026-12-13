// Trim and validate Nominatim jsonv2 results. Run: node parse-and-validate.mjs
// Sample is the "Unter den Linden 1 Berlin" result from the official Search docs.
const SAMPLE = [{
  address: { "ISO3166-2-lvl4": "DE-BE", borough: "Mitte", city: "Berlin", country: "Deutschland",
    country_code: "de", house_number: "1", neighbourhood: "Friedrichswerder", postcode: "10117",
    road: "Unter den Linden", suburb: "Mitte" },
  class: "historic", display_name: "Kommandantenhaus, 1, Unter den Linden, Friedrichswerder, Mitte, Berlin, 10117, Deutschland",
  importance: 0.81, lat: "52.51720765", lon: "13.397834399325466", place_id: 108681845, type: "house",
}, { address: { road: "Unter den Linden", city: "Berlin", country_code: "de" }, place_rank: 26,
     display_name: "Unter den Linden, Berlin", lat: "52.517", lon: "13.39" }];

export function toCandidates(results, { allowedCountries }) {
  return results.flatMap((r) => {
    const lat = Number(r.lat), lon = Number(r.lon);
    const a = r.address ?? {};
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return [];
    if (allowedCountries && !allowedCountries.includes(a.country_code)) return [];
    const rank = Number(r.place_rank ?? (a.house_number ? 30 : 0));
    const precision = a.house_number || rank >= 30 ? "house" : rank >= 26 ? "street" : "area";
    return [{ label: r.display_name, lat, lon, precision,
      locality: a.city ?? a.town ?? a.village ?? a.hamlet ?? a.suburb ?? null, postcode: a.postcode ?? null }];
  });
}
const c = toCandidates(SAMPLE, { allowedCountries: ["de"] });
console.assert(c.length === 2 && c[0].precision === "house" && c[1].precision === "street");
console.assert(toCandidates(SAMPLE, { allowedCountries: ["us"] }).length === 0);
console.log(c);
