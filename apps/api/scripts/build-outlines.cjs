// Writes the country outlines the web globe uses for clicking. Run from anywhere:
// node apps/api/scripts/build-outlines.cjs
const { writeFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { feature } = require("topojson-client");
const atlas = require("world-atlas/countries-110m.json");
const countries = require("world-countries");

const codes = new Map(countries.map((country) => [country.ccn3, country.cca2]));
const round = (value) => (Array.isArray(value) ? value.map(round) : Math.round(value * 100) / 100);

// Rounding can collapse a tiny island to a point, which the globe's hexagon builder rejects.
const solid = (ring) => new Set(ring.map(String)).size >= 3;
const clean = ({ type, coordinates }) => {
  const rounded = round(coordinates);
  return {
    type,
    coordinates:
      type === "Polygon" ? rounded : rounded.filter((polygon) => solid(polygon[0])),
  };
};

const features = feature(atlas, atlas.objects.countries).features.flatMap((outline) => {
  const code = codes.get(outline.id);
  if (!code) return [];
  return [
    {
      type: "Feature",
      properties: { code },
      geometry: clean(outline.geometry),
    },
  ];
});

const target = resolve(__dirname, "../../web/public/countries.json");
writeFileSync(target, JSON.stringify({ type: "FeatureCollection", features }));
console.log(`Wrote ${features.length} outlines to ${target}`);
