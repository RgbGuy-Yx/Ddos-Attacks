/** Regenerates src/geo/country-centroids.json from the world-countries dataset. */
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const countries = require("world-countries");

const entries = countries
  .filter((c) => c.cca2 && c.latlng?.length === 2)
  .sort((a, b) => a.cca2.localeCompare(b.cca2))
  .map((c) => [c.cca2, { name: c.name.common, lat: c.latlng[0], lng: c.latlng[1] }]);

writeFileSync(
  resolve(__dirname, "../src/geo/country-centroids.json"),
  `${JSON.stringify(Object.fromEntries(entries), null, 2)}\n`,
);
console.log(`Wrote ${entries.length} centroids`);
