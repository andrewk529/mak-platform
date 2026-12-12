/**
 * Market Insights: a snapshot exported by the MAK Market Leverage Model
 * (export_insights.py in the mak-market-model repo), bundled with the app.
 * Replace src/market/insights.json with a new export to update it.
 */
import data from "./insights.json";

export const insights = data;

/** The full interactive model (Streamlit), where anyone can run it on Redfin data. */
export const MODEL_APP_URL = "https://mak-market-model-j4izkgsmbn3razcnpq9zmn.streamlit.app/";

/** Fixed series colors, by submarket order in the snapshot (never by rank). */
export const SERIES = ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#008a17", "#6a4ce2"];

export function seriesColor(name) {
  const i = data.submarkets.findIndex((s) => s.name === name);
  return SERIES[i % SERIES.length] || "#666666";
}

/** The submarket record for a property location ("Wilmington, DE"), or null. */
export function insightFor(location) {
  const name = data.locations?.[location];
  return name ? data.submarkets.find((s) => s.name === name) || null : null;
}

export function readTone(read) {
  if (read === "Seller leverage") return "bg-emerald-100 text-emerald-800";
  if (read === "Buyer leverage") return "bg-sky-100 text-sky-800";
  return "bg-slate-100 text-slate-700";
}

export const fmtSigned = (x, d = 1) => (x == null ? "–" : `${x > 0 ? "+" : ""}${x.toFixed(d)}`);
