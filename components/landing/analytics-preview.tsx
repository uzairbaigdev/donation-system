<<<<<<< HEAD
﻿import "server-only";

import { Card } from "@/components/ui/card";
import { formatCompactNumber } from "@/lib/number-format";
import { getLandingCollectionSnapshot } from "@/lib/landing-collections";

const barCells = 40;
const formatAmount = (value: number) => formatCompactNumber(value);

export function AnalyticsPreviewFallback() {
  return <section aria-label="Analytics preview" className="mx-auto max-w-7xl px-5 py-16 sm:px-8 sm:py-22"><p className="rounded-xl border border-border bg-card p-5 text-sm text-muted-foreground">Loading verified collection data…</p></section>;
}

export async function AnalyticsPreview() {
  const snapshot = await getLandingCollectionSnapshot();
  const collections = snapshot.cities;
  const scale = Math.max(1, ...collections.map((city) => city.amount));
  const totalCollected = collections.reduce((total, city) => total + city.amount, 0);
  const totalBoxes = collections.reduce((total, city) => total + city.boxes, 0);
  const metrics = [
    { label: "Verified this month", value: snapshot.available ? `PKR ${formatAmount(totalCollected)}` : "Unavailable" },
    { label: "Boxes with collections", value: snapshot.available ? formatAmount(totalBoxes) : "Unavailable" },
    { label: "Average per contributing box", value: snapshot.available ? `PKR ${formatAmount(totalBoxes ? Math.round(totalCollected / totalBoxes) : 0)}` : "Unavailable" },
  ];

=======
import { Card } from "@/components/ui/card";
import { formatCompactNumber } from "@/lib/number-format";

// Public illustration only; authenticated reports contain the actual workbook data.
const collections = [
  { city: "Karachi", amount: 480000, boxes: 800 },
  { city: "Faisalabad", amount: 420000, boxes: 700 },
  { city: "Lahore", amount: 310000, boxes: 620 },
  { city: "Hyderabad", amount: 265000, boxes: 530 },
  { city: "Islamabad", amount: 185000, boxes: 370 },
  { city: "Multan", amount: 140000, boxes: 280 },
];

const scale = 500000;
const barCells = 40;
const formatAmount = (value: number) => formatCompactNumber(value);
const totalCollected = collections.reduce((total, city) => total + city.amount, 0);
const totalBoxes = collections.reduce((total, city) => total + city.boxes, 0);
const metrics = [
  { label: "Total collected", value: `PKR ${formatAmount(totalCollected)}` },
  { label: "Boxes with collections", value: formatAmount(totalBoxes) },
  { label: "Average per contributing box", value: `PKR ${formatAmount(Math.round(totalCollected / totalBoxes))}` },
];

export function AnalyticsPreview() {
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
  return (
    <section id="analytics" aria-labelledby="analytics-title" className="mx-auto max-w-7xl scroll-mt-6 px-5 py-16 sm:px-8 sm:py-22">
      <div>
        <p className="text-xs font-bold tracking-[0.18em] text-accent-strong uppercase">Analytics preview</p>
        <h2 id="analytics-title" className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">Monthly collection snapshot</h2>
<<<<<<< HEAD
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">Verified Rider collections from real, non-demo donation boxes across Pakistan.</p>
        <p id="metrics-note" className="mt-5 inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold">{snapshot.available ? `Live verified data · ${snapshot.month}` : "Live collection data is temporarily unavailable"}</p>
=======
        <p className="mt-3 max-w-2xl text-sm text-muted-foreground">Six-city illustration. Sign in for actual source reports.</p>
        <p id="metrics-note" className="mt-5 inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold">Illustrative data · Monthly reporting period</p>
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
      </div>
      <dl aria-describedby="metrics-note" className="mt-4 grid gap-3 md:grid-cols-3">
        {metrics.map(({ label, value }) => (
          <div key={label} className="rounded-xl border border-border bg-card p-5">
            <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
            <dd className="mt-2 text-2xl font-bold tracking-tight text-accent-strong tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <Card className="mt-5 p-5 sm:p-7">
        <figure aria-labelledby="chart-title">
          <figcaption>
<<<<<<< HEAD
            <span className="inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold">Verified collection data</span>
            <h3 id="chart-title" className="mt-3 text-lg font-bold">City-wise collections</h3>
            <p className="mt-1 text-sm text-muted-foreground">{snapshot.month} · Pakistani rupees (PKR)</p>
          </figcaption>
          {!snapshot.available ? <p className="mt-6 rounded-xl bg-surface p-4 text-sm text-muted-foreground">Verified collection totals could not be loaded. Please try again later.</p> : collections.length === 0 ? <p className="mt-6 rounded-xl bg-surface p-4 text-sm text-muted-foreground">No verified real-box collections have been recorded this month yet.</p> : <ul className="mt-6 space-y-5">
=======
            <span className="inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold">Illustrative data</span>
            <h3 id="chart-title" className="mt-3 text-lg font-bold">City-wise collections</h3>
            <p className="mt-1 text-sm text-muted-foreground">Monthly reporting period · Pakistani rupees (PKR)</p>
          </figcaption>
          <ul className="mt-6 space-y-5">
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
            {collections.map(({ city, amount }) => (
              <li key={city}>
                <div className="mb-2 flex flex-wrap justify-between gap-x-3 text-sm font-semibold">
                  <span>{city}</span>
                  <span className="tabular-nums">PKR {formatAmount(amount)}</span>
                </div>
                <div aria-hidden="true" data-cell-bar={city} className="grid h-5 gap-[3px] sm:h-6 sm:gap-1" style={{ gridTemplateColumns: `repeat(${barCells}, minmax(0, 1fr))` }}>
                  {Array.from({length:barCells},(_,index)=>{
                    const fill=Math.max(0,Math.min(1,amount/scale*barCells-index))*100;
                    return <span key={index} className="rounded-[3px] bg-surface" style={{background:fill>0?`linear-gradient(to right, var(--accent-strong) ${fill}%, var(--surface) ${fill}%)`:undefined}}/>;
                  })}
                </div>
              </li>
            ))}
<<<<<<< HEAD
          </ul>}
          <div aria-hidden="true" className="mt-3 flex justify-between text-xs text-muted-foreground">
            <span>0</span><span>{formatAmount(Math.round(scale / 2))}</span><span>{formatAmount(scale)} PKR</span>
=======
          </ul>
          <div aria-hidden="true" className="mt-3 flex justify-between text-xs text-muted-foreground">
            <span>0</span><span>250k</span><span>500k PKR</span>
>>>>>>> 19a0f2c746500636563e471676de02968aa7b3bd
          </div>
        </figure>
      </Card>
    </section>
  );
}
