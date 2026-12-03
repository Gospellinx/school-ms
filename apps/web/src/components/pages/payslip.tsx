"use client";
import * as React from "react";
import { naira } from "@/lib/format";

export interface PayLine { name: string; amountKobo: number }
export interface SlipLike { name?: string; baseKobo: number; allowances: PayLine[]; deductions: PayLine[]; grossKobo: number; netKobo: number; bankName?: string | null; accountNumber?: string | null }

export function PayslipCard({ slip, month }: { slip: SlipLike; month: string }) {
  return (
    <div className="break-inside-avoid rounded-2xl border border-line p-4 text-sm">
      <div className="flex justify-between"><p className="font-bold">{slip.name ?? "Payslip"}</p><p className="text-muted">{month}</p></div>
      <dl className="mt-3 grid grid-cols-[1fr_auto] gap-y-1">
        <dt>Basic salary</dt><dd className="text-right tabular-nums">{naira(slip.baseKobo)}</dd>
        {slip.allowances.map((x) => <React.Fragment key={x.name}><dt className="text-muted">+ {x.name}</dt><dd className="text-right tabular-nums">{naira(x.amountKobo)}</dd></React.Fragment>)}
        <dt className="font-semibold">Gross</dt><dd className="text-right font-semibold tabular-nums">{naira(slip.grossKobo)}</dd>
        {slip.deductions.map((x) => <React.Fragment key={x.name}><dt className="text-muted">− {x.name}</dt><dd className="text-right tabular-nums">{naira(x.amountKobo)}</dd></React.Fragment>)}
        <dt className="mt-1 border-t border-line pt-1 font-bold">Take-home</dt><dd className="mt-1 border-t border-line pt-1 text-right font-bold tabular-nums">{naira(slip.netKobo)}</dd>
      </dl>
      {slip.accountNumber ? <p className="mt-2 text-xs text-muted">Paid to {slip.bankName} {slip.accountNumber}</p> : null}
    </div>
  );
}

