"use client";
import { Printer, Wallet } from "lucide-react";
import { PageHeader } from "@/components/shell/page-header";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Async, Empty } from "@/components/ui/feedback";
import { PayslipCard, type SlipLike } from "@/components/pages/payslip";
import { useApi } from "@/lib/api";
import { useStaff } from "@/lib/session";

export default function Payslips() {
  const me = useStaff();
  const { data, error } = useApi<(SlipLike & { id: string; month: string; status: string })[]>("payroll/my-payslips");
  return (
    <>
      <PageHeader title="My payslips" subtitle="Your pay for each month once the proprietor approves the payroll." actions={<Button variant="outline" onClick={() => window.print()}><Printer className="h-4 w-4" /> Print</Button>} />
      <Card className="print-sheet">
        <Async data={data} error={error}>
          {(rows) => rows.length ? (
            <div className="grid gap-4 md:grid-cols-2">{rows.map((s) => <PayslipCard key={s.id} slip={{ ...s, name: me.staff.fullName }} month={s.month} />)}</div>
          ) : <Empty icon={Wallet} title="No payslips yet">They appear here after the school runs and approves payroll.</Empty>}
        </Async>
      </Card>
    </>
  );
}
