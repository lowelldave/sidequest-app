"use client";

import { useId, useState } from "react";
import { formatDate, money } from "@/lib/format";
import { useShop } from "@/lib/store";
import { TRANSACTION_LABEL, type Transaction, type TransactionType } from "@/lib/types";
import { Badge, QUALITY_TONE } from "./ui";

const TYPE_TONE: Record<TransactionType, "green" | "red" | "blue"> = {
  sale: "green",
  refund: "red",
  restock: "blue",
};

/** How many rows show before "Show more". */
const FIRST_PAGE = 8;

/**
 * A folded-away list of every transaction for one toy, newest first. It starts closed so
 * the details stay short; the header says how many there are.
 */
export function ToyHistory({ toyId, currency }: { toyId: string; currency: string }) {
  const data = useShop();
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const bodyId = useId();

  const history: Transaction[] = (data?.transactions ?? [])
    .filter((t) => t.toyId === toyId)
    .sort((a, b) => b.date.localeCompare(a.date));
  const shown = all ? history : history.slice(0, FIRST_PAGE);

  return (
    <section className="mt-5 rounded-lg border border-line">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-controls={bodyId}
        className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left text-sm font-medium hover:bg-surface-2 focus-visible:-outline-offset-2"
      >
        <svg
          viewBox="0 0 20 20"
          className={`size-4 shrink-0 text-muted transition-transform duration-300 ease-out motion-reduce:transition-none ${
            open ? "rotate-90" : ""
          }`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M7 4l6 6-6 6" />
        </svg>
        Transaction history
        <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-medium text-muted">{history.length}</span>
        <span className="ml-auto text-xs font-normal text-muted">{open ? "Hide" : "Show"}</span>
      </button>

      <div
        id={bodyId}
        inert={!open}
        className={`grid transition-[grid-template-rows,opacity] duration-300 ease-out motion-reduce:transition-none ${
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0"
        }`}
      >
        <div className="overflow-hidden">
          {!data ? (
            <p className="px-3 pb-3 text-sm text-muted">Loading…</p>
          ) : history.length === 0 ? (
            <p className="px-3 pb-3 text-sm text-muted">No transactions for this toy yet.</p>
          ) : (
            <>
              <ul className="divide-y divide-line border-t border-line">
                {shown.map((t) => (
                  <li key={t.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={TYPE_TONE[t.type]}>{TRANSACTION_LABEL[t.type]}</Badge>
                        <Badge tone={QUALITY_TONE[t.quality]}>{t.quality}</Badge>
                        <span className="text-xs text-muted tabular-nums">× {t.quantity}</span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted">
                        {formatDate(t.date)}
                        {t.recordedBy && ` · ${t.recordedBy}`}
                      </p>
                    </div>
                    <p className="shrink-0 font-medium tabular-nums">{money(t.amount, currency)}</p>
                  </li>
                ))}
              </ul>
              {history.length > FIRST_PAGE && (
                <button
                  type="button"
                  onClick={() => setAll(!all)}
                  className="w-full border-t border-line px-3 py-2 text-left text-xs font-medium text-accent hover:bg-surface-2"
                >
                  {all ? "Show fewer" : `Show all ${history.length}`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
