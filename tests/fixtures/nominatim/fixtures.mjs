// Nominatim jsonv2 fixtures keyed by lowercase query substring.
export const DC = { place_id: 1, lat: "38.8976997", lon: "-77.0365532", display_name: "1600, Pennsylvania Avenue Northwest, Washington, District of Columbia, 20500, United States",
  addresstype: "building", address: { house_number: "1600", road: "Pennsylvania Avenue Northwest", city: "Washington", state: "District of Columbia", postcode: "20500", country: "United States", country_code: "us" } };
export const NYC = { place_id: 2, lat: "40.7484", lon: "-73.9857", display_name: "350, 5th Avenue, New York, New York, 10118, United States",
  addresstype: "building", address: { house_number: "350", road: "5th Avenue", city: "New York", state: "New York", postcode: "10118", country: "United States", country_code: "us" } };
export const LONDON = { place_id: 3, lat: "51.5034", lon: "-0.1276", display_name: "10, Downing Street, London, SW1A 2AA, United Kingdom",
  addresstype: "building", address: { house_number: "10", road: "Downing Street", city: "London", postcode: "SW1A 2AA", country: "United Kingdom", country_code: "gb" } };
export const SEARCH = [
  ["pennsylvania", [DC]], ["5th ave", [NYC]], ["downing", [LONDON]], ["zzzz nowhere", []],
];
