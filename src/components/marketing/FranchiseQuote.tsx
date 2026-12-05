import { useEffect, useState } from "react";
import {
  FRANCHISE_INCLUDED_LOCATIONS,
  FRANCHISE_BASE_PENCE,
  FRANCHISE_EXTRA_LOCATION_PENCE,
  FRANCHISE_MAX_LOCATIONS,
  franchiseLocationCount,
  franchiseMonthlyPence,
  formatFranchisePrice,
} from "@/lib/franchise-pricing";

export function FranchiseQuote() {
  const [input, setInput] = useState(String(FRANCHISE_INCLUDED_LOCATIONS));
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => setHydrated(true), []);
  const count = franchiseLocationCount(input);
  return (
    <section aria-labelledby="franchise-heading" className="bg-[color:var(--color-cream)]">
      <div className="mx-auto grid max-w-[1400px] gap-8 px-4 py-14 md:grid-cols-2 md:px-8 md:py-20">
        <div>
          <div className="eyebrow">Franchise early access</div>
          <h2 id="franchise-heading" className="mt-4 display-black text-3xl md:text-5xl">
            One network. Separate food businesses.
          </h2>
          <p className="mt-5 text-black/65">
            Planned package for franchise headquarters and independent franchisees, with central
            standards, separate business permissions and network reporting.
          </p>
          <ul className="mt-5 space-y-2 text-sm text-black/65">
            <li>Five operational premises included.</li>
            <li>Non-operational headquarters does not count towards the allowance.</li>
            <li>
              Additional premises: {formatFranchisePrice(FRANCHISE_EXTRA_LOCATION_PENCE)} each.
            </li>
          </ul>
        </div>
        <div className="card-polished p-5 md:p-8">
          <h3 className="display-black text-2xl">Estimate your network subscription</h3>
          <p className="mt-2 text-sm text-black/65">
            From {formatFranchisePrice(FRANCHISE_BASE_PENCE)} per month, excluding VAT.
          </p>
          <label htmlFor="franchise-sites" className="mt-5 block text-sm font-semibold">
            Operational food premises
          </label>
          <input
            id="franchise-sites"
            type="number"
            inputMode="numeric"
            min={1}
            max={FRANCHISE_MAX_LOCATIONS}
            step={1}
            value={input}
            disabled={!hydrated}
            onChange={(event) => setInput(event.target.value)}
            className="fld mt-2"
            aria-invalid={count === null}
            aria-describedby="franchise-estimate-note"
          />
          <p className="mt-5 text-4xl font-black tabular-nums" aria-live="polite">
            {count === null
              ? "Enter a valid location count"
              : formatFranchisePrice(franchiseMonthlyPence(count))}
          </p>
          <p id="franchise-estimate-note" className="mt-2 text-sm text-black/65">
            Indicative monthly estimate, not a checkout or binding quote. For 20 or more premises,
            ask about volume pricing. Franchise licensing is subject to release and activation.
          </p>
          {hydrated && count !== null && (
            <a
              href={`/contact?franchiseSites=${count}`}
              className="btn-red mt-6 inline-flex w-full justify-center"
            >
              Request franchise early access
            </a>
          )}
        </div>
      </div>
    </section>
  );
}
