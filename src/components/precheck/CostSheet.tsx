import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { FileText } from "lucide-react";
import { money } from "@/lib/format";
import type { PreCheck } from "@/hooks/usePrecheck";

export function CostSheet({ result }: { result: PreCheck }) {
  const { coverage, patient, plan } = result;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4 text-teal-600 dark:text-teal-400" /> Patient cost sheet
        </CardTitle>
        <CardDescription className="tabular-nums">
          {patient.name} · {plan.payer_name} {plan.plan_name} · benefit left{" "}
          {money(coverage.remaining_before)} of {money(plan.annual_max)}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <table className="w-full text-sm tabular-nums">
          <caption className="sr-only">
            Per-procedure fee, plan payment, and patient responsibility
          </caption>
          <thead>
            <tr className="text-left text-xs text-muted-foreground">
              <th scope="col" className="pb-1">Procedure</th>
              <th scope="col" className="pb-1 text-right">Fee</th>
              <th scope="col" className="pb-1 text-right">Plan pays</th>
              <th scope="col" className="pb-1 text-right">Patient owes</th>
            </tr>
          </thead>
          <tbody>
            {coverage.lines.map((l, i) => (
              <tr key={i} className="border-t">
                <td className="py-1.5">
                  <div className="font-medium">
                    {l.cdt_code}
                    {l.tooth ? ` · #${l.tooth}` : ""}
                  </div>
                  <div className="text-xs text-muted-foreground">{l.description}</div>
                </td>
                <td className="text-right align-top">{money(l.fee)}</td>
                <td className="text-right align-top text-teal-600 dark:text-teal-400">
                  {money(l.plan_pays)}
                </td>
                <td className="text-right align-top font-medium">{money(l.patient_owes)}</td>
              </tr>
            ))}
            <tr className="border-t-2 font-semibold">
              <td className="py-1.5">Total</td>
              <td className="text-right">{money(coverage.total_fee)}</td>
              <td className="text-right text-teal-600 dark:text-teal-400">
                {money(coverage.total_plan_pays)}
              </td>
              <td className="text-right">{money(coverage.total_patient_owes)}</td>
            </tr>
          </tbody>
        </table>
      </CardContent>
    </Card>
  );
}
