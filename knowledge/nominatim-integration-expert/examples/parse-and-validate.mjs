// Trim and validate Nominatim jsonv2 results. Run: node parse-and-validate.mjs
// Berlin samples are from the official Search docs; the US sample is illustrative. Coverage = US only (D13).
const SAMPLE = [{ address: { house_number: "1600", road: "Pennsylvania Avenue Northwest", city: "Washington",
    state: "District of Columbia", postcode: "20500", country: "United States", country_code: "us" },
  display_name: "1600, Pennsylvania Avenue Northwest, Washington, District of Columbia, 20500, United States",
  lat: "38.8976633", lon: "-77.036650", place_rank: 30 }, {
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
    return [{ label: r.display_name, lat, lon, precision, countryCode: a.country_code,
      locality: a.city ?? a.town ?? a.village ?? a.hamlet ?? a.suburb ?? null, postcode: a.postcode ?? null }];
  });
}
const c = toCandidates(SAMPLE, { allowedCountries: ["us"] });
console.assert(c.length === 1 && c[0].precision === "house" && c[0].countryCode === "us"); // Berlin rows rejected
console.assert(toCandidates(SAMPLE, {}).length === 3);
console.log(c);
