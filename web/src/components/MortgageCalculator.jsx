import { useMemo, useState } from "react";

const usd = (n) => n.toLocaleString(undefined, { style: "currency", currency: "USD", maximumFractionDigits: 0 });

/**
 * Monthly payment estimate (principal & interest, taxes, insurance, HOA, PMI).
 * Rewritten for the MVP; the original component in src/ was cut off mid-file.
 */
export default function MortgageCalculator() {
  const [f, setF] = useState({ price: 450000, down: 90000, rate: 7.25, years: 30, tax: 4800, insurance: 1200, hoa: 0, pmiRate: 0.5 });
  const set = (k) => (e) => setF({ ...f, [k]: Number(e.target.value) });

  const r = useMemo(() => {
    const loan = Math.max(0, f.price - f.down);
    const n = f.years * 12;
    const i = f.rate / 100 / 12;
    const pi = loan === 0 ? 0 : i === 0 ? loan / n : (loan * i) / (1 - Math.pow(1 + i, -n));
    const ltv = f.price > 0 ? loan / f.price : 0;
    const pmi = ltv > 0.8 ? (loan * f.pmiRate) / 100 / 12 : 0;
    const tax = f.tax / 12;
    const ins = f.insurance / 12;
    const total = pi + tax + ins + f.hoa + pmi;
    return { loan, pi, ltv, pmi, tax, ins, total, totalInterest: pi * n - loan };
  }, [f]);

  const fields = [
    ["price", "Home price ($)"],
    ["down", "Down payment ($)"],
    ["rate", "Interest rate (%)", 0.125],
    ["years", "Term (years)"],
    ["tax", "Property tax ($/year)"],
    ["insurance", "Homeowners insurance ($/year)"],
    ["hoa", "HOA ($/month)"],
    ["pmiRate", "PMI rate if under 20% down (%/year)", 0.05],
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 py-6 grid lg:grid-cols-3 gap-6">
      <div className="card lg:col-span-2">
        <h2 className="font-semibold text-lg mb-4">Mortgage calculator</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {fields.map(([k, label, step]) => (
            <div key={k}>
              <label className="label">{label}</label>
              <input className="input" type="number" min="0" step={step || 1} value={f[k]} onChange={set(k)} />
            </div>
          ))}
        </div>
      </div>
      <div className="card">
        <div className="text-xs text-slate-500">Estimated monthly payment</div>
        <div className="text-3xl font-bold text-emerald-700 mb-4">{usd(r.total)}</div>
        <dl className="grid grid-cols-2 gap-y-2 text-sm">
          <dt className="text-slate-500">Principal & interest</dt><dd className="text-right">{usd(r.pi)}</dd>
          <dt className="text-slate-500">Property tax</dt><dd className="text-right">{usd(r.tax)}</dd>
          <dt className="text-slate-500">Insurance</dt><dd className="text-right">{usd(r.ins)}</dd>
          <dt className="text-slate-500">HOA</dt><dd className="text-right">{usd(f.hoa)}</dd>
          <dt className="text-slate-500">PMI</dt><dd className="text-right">{usd(r.pmi)}</dd>
          <dt className="text-slate-500 pt-2 border-t">Loan amount</dt><dd className="text-right pt-2 border-t">{usd(r.loan)}</dd>
          <dt className="text-slate-500">Loan-to-value</dt><dd className="text-right">{(r.ltv * 100).toFixed(1)}%</dd>
          <dt className="text-slate-500">Total interest</dt><dd className="text-right">{usd(Math.max(0, r.totalInterest))}</dd>
        </dl>
        <p className="text-xs text-slate-400 mt-4">Estimate only. Not a loan offer or commitment to lend.</p>
      </div>
    </div>
  );
}
