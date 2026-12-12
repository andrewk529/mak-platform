/**
 * Copies the compiled ABI and bytecode of the three MVP contracts into
 * web/src/contracts/sandbox-contracts.json, which the in-browser demo deploys.
 * Compile without coverage first: coverage runs instrument the bytecode.
 *
 *   npm run web:contracts                      # compile + export
 *   node scripts/export-bytecode.js --check   # CI: fail if the file is stale
 */
const fs = require("fs");
const path = require("path");

const NAMES = ["PropertyToken", "RevenueDistribution", "PropertyMarketplace"];
const root = path.join(__dirname, "..");
const out = path.join(root, "web", "src", "contracts", "sandbox-contracts.json");

const data = {};
for (const n of NAMES) {
  const a = JSON.parse(fs.readFileSync(path.join(root, "artifacts", "contracts", `${n}.sol`, `${n}.json`), "utf8"));
  data[n] = { abi: a.abi, bytecode: a.bytecode };
}
const text = JSON.stringify(data, null, 2) + "\n";

if (process.argv.includes("--check")) {
  const current = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
  if (current !== text) {
    console.error("web/src/contracts/sandbox-contracts.json is out of date. Run: npm run web:contracts");
    process.exit(1);
  }
  console.log("sandbox-contracts.json matches the compiled contracts.");
} else {
  fs.writeFileSync(out, text);
  console.log(`Wrote ${path.relative(root, out)}`);
}
