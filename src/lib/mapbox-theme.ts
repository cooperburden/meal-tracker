import type mapboxgl from "mapbox-gl";

// Retunes the stock `dark-v11` style (which is pure grayscale but quite
// dark) toward a lighter, neutral gray palette — no blue tint anywhere,
// including water, per explicit preference over the earlier navy-tinted
// version. Water stays distinguishable from land purely via contrast
// (darker), not hue.
export function applyAppleMapsDarkTheme(map: mapboxgl.Map) {
  // setPaintProperty's overloads narrow `prop` per layer type, which doesn't
  // fit a generic helper spanning fill/line/background layers — the property
  // names are still valid, just not statically checkable here.
  const set = (layerId: string, prop: string, value: unknown) => {
    if (map.getLayer(layerId)) {
      (map.setPaintProperty as (id: string, prop: string, value: unknown) => void)(
        layerId,
        prop,
        value
      );
    }
  };

  const landColor = [
    "interpolate",
    ["linear"],
    ["zoom"],
    9,
    "hsl(0, 0%, 35%)",
    11,
    "hsl(0, 0%, 35%)",
  ];

  set("land", "background-color", landColor);
  set("national-park", "fill-color", "hsl(100, 12%, 30%)");
  set("landuse", "fill-color", "hsl(100, 8%, 30%)");
  set("water", "fill-color", "hsl(0, 0%, 19%)");
  set("waterway", "line-color", "hsl(0, 0%, 19%)");
  set("land-structure-polygon", "fill-color", landColor);
  set("land-structure-line", "line-color", landColor);
  set("aeroway-polygon", "fill-color", "hsl(0, 0%, 48%)");
  set("aeroway-line", "line-color", "hsl(0, 0%, 48%)");
  set("building", "fill-color", "hsl(0, 0%, 39%)");
  set("building", "fill-outline-color", "hsl(0, 0%, 29%)");

  const roadColor = "hsl(0, 0%, 66%)";
  set("road-simple", "line-color", roadColor);
  set("bridge-simple", "line-color", roadColor);
  set("bridge-case-simple", "line-color", landColor);
  set("tunnel-simple", "line-color", roadColor);

  set("road-rail", "line-color", [
    "interpolate",
    ["linear"],
    ["zoom"],
    13,
    "hsl(0, 0%, 38%)",
    17,
    "hsl(0, 0%, 34%)",
  ]);
  set("bridge-rail", "line-color", "hsl(0, 0%, 34%)");

  applyFoodPoiLabelBoost(map, "dark");
}

// Cream/pastel light theme modeled on Snapchat's Snap Map styling (per
// explicit user request): cream land, pastel-green parks, white roads,
// soft blue water — a warmer, friendlier look than Mapbox's stock
// `light-v11`, which is used as the base style since it shares the same
// layer schema as `dark-v11` (both built on the mapbox-streets vector
// source), so the same `set()` calls as the dark theme apply cleanly here.
export function applySnapMapLightTheme(map: mapboxgl.Map) {
  const set = (layerId: string, prop: string, value: unknown) => {
    if (map.getLayer(layerId)) {
      (map.setPaintProperty as (id: string, prop: string, value: unknown) => void)(
        layerId,
        prop,
        value
      );
    }
  };

  const landColor = "hsl(45, 38%, 88%)";
  const roadColor = "hsl(0, 0%, 100%)";

  set("land", "background-color", landColor);
  set("national-park", "fill-color", "hsl(100, 40%, 75%)");
  set("landuse", "fill-color", "hsl(100, 30%, 78%)");
  set("water", "fill-color", "hsl(200, 60%, 75%)");
  set("waterway", "line-color", "hsl(200, 60%, 70%)");
  set("land-structure-polygon", "fill-color", landColor);
  set("land-structure-line", "line-color", landColor);
  set("aeroway-polygon", "fill-color", "hsl(45, 15%, 80%)");
  set("aeroway-line", "line-color", "hsl(45, 15%, 80%)");
  set("building", "fill-color", "hsl(40, 25%, 83%)");
  set("building", "fill-outline-color", "hsl(40, 20%, 72%)");

  set("road-simple", "line-color", roadColor);
  set("bridge-simple", "line-color", roadColor);
  set("bridge-case-simple", "line-color", landColor);
  set("tunnel-simple", "line-color", roadColor);

  set("road-rail", "line-color", "hsl(45, 10%, 70%)");
  set("bridge-rail", "line-color", "hsl(45, 10%, 70%)");

  applyFoodPoiLabelBoost(map, "light");
}

// Restaurants/cafes/bars share Mapbox's generic POI label layer with every
// other point of interest (police stations, gyms, libraries...), gated
// behind a "filterrank" importance threshold that only relaxes at very high
// zoom — so a real chain like Taco Bell doesn't get a label until you're
// almost at street level, rendered in the same dim gray italic text as
// everything else. This finds restaurants specifically (`class ===
// "food_and_drink"`, confirmed by inspecting real rendered POI features)
// and bypasses that gate past a reasonable "browsing the area" zoom, styled
// bright/bold/larger so an unlogged restaurant is as easy to spot as one
// that's already pinned — without touching how any other POI type behaves.
function applyFoodPoiLabelBoost(map: mapboxgl.Map, theme: "dark" | "light") {
  if (!map.getLayer("poi-label")) return;

  const foodClass: mapboxgl.Expression = ["==", ["get", "class"], "food_and_drink"];
  const baseFilter = map.getFilter("poi-label");
  if (baseFilter) {
    map.setFilter("poi-label", [
      "any",
      baseFilter,
      ["all", foodClass, [">=", ["zoom"], 13]],
    ]);
  }

  const [foodColor, otherColor] =
    theme === "light" ? ["hsl(150, 70%, 25%)", "hsl(0, 0%, 35%)"] : ["hsl(0, 0%, 97%)", "hsl(0, 0%, 53%)"];
  map.setPaintProperty("poi-label", "text-color", ["case", foodClass, foodColor, otherColor]);
  map.setPaintProperty("poi-label", "text-halo-width", ["case", foodClass, 1.4, 0.5]);

  // `text-size` only allows a zoom expression at the top level, so the
  // food/other distinction has to live inside each zoom stop rather than
  // wrapping the whole thing in `case`.
  map.setLayoutProperty("poi-label", "text-size", [
    "interpolate",
    ["linear"],
    ["zoom"],
    10,
    ["case", foodClass, 13, 11],
    16,
    ["case", foodClass, 15, 12],
    18,
    ["case", foodClass, 16, 14],
  ]);

  const baseFont = map.getLayoutProperty("poi-label", "text-font");
  map.setLayoutProperty("poi-label", "text-font", [
    "case",
    foodClass,
    ["literal", ["DIN Pro Bold", "Arial Unicode MS Bold"]],
    baseFont,
  ]);
}
