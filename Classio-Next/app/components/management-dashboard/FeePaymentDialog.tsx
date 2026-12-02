"use client";

import { useId, useState, type FormEvent } from "react";
import { SharedModalBackdrop } from "../shared/BentoShell";
import { formatINR, type PupilRecord } from "../shared/demo-pupil-records";

export function FeePaymentDialog({ pupil, onClose, onRecord }: {
  pupil: PupilRecord;
  onClose: () => void;
  onRecord: (amountInPaise: number) => void;
}) {
  const amountId = useId();
  const [amount, setAmount] = useState("");
  const [error, setError] = useState("");
  const balanceInPaise = Math.round((pupil.annualFee - pupil.paidFee) * 100);
  const balance = balanceInPaise / 100;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = amount.trim();
    const amountInPaise = Math.round(Number(value) * 100);

    if (!/^(?:\d+(?:\.\d{1,2})?|\.\d{1,2})$/.test(value) || !Number.isSafeInteger(amountInPaise) || amountInPaise <= 0) {
      setError("Enter an amount greater than ₹0 with up to two decimal places.");
      return;
    }
    if (amountInPaise > balanceInPaise) {
      setError(`The payment cannot exceed the ${formatINR(balance)} balance due.`);
      return;
    }
    onRecord(amountInPaise);
  }

  return (
    <SharedModalBackdrop title="Record fee payment" subtitle={`${pupil.name} · Class ${pupil.grade}`} onClose={onClose}>
      <form className="space-y-4" onSubmit={submit} onKeyDown={(event) => {
        if (event.key === "Escape") onClose();
      }}>
        <dl className="grid grid-cols-2 gap-3 rounded-2xl bg-slate-50 p-3.5 text-slate-900 dark:bg-white/5 dark:text-white">
          <div>
            <dt className="text-xs text-slate-600 dark:text-slate-300">Paid so far</dt>
            <dd className="mt-1 font-medium tabular-nums">{formatINR(pupil.paidFee)}</dd>
          </div>
          <div>
            <dt className="text-xs text-slate-600 dark:text-slate-300">Balance due</dt>
            <dd className="mt-1 font-medium tabular-nums">{formatINR(balance)}</dd>
          </div>
        </dl>
        <div>
          <label htmlFor={amountId} className="block text-sm font-medium text-slate-800 dark:text-white">Amount received (₹)</label>
          <input
            id={amountId}
            type="text"
            inputMode="decimal"
            autoFocus
            value={amount}
            onChange={(event) => { setAmount(event.target.value); setError(""); }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${amountId}-error` : undefined}
            placeholder="e.g. 1500"
            className="mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-base text-slate-900 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:border-white/20 dark:bg-white/5 dark:text-white"
          />
          {error && <p id={`${amountId}-error`} role="alert" className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full border border-slate-300 px-4 py-2 text-sm font-medium text-slate-800 dark:border-white/20 dark:text-white">Cancel</button>
          <button type="submit" className="rounded-full bg-[#18181B] px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-white dark:text-[#18181B]">Save payment</button>
        </div>
      </form>
    </SharedModalBackdrop>
  );
}
