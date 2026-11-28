import { Card } from "@/components/ui/card";
import { money } from "@/lib/format";
import type { PreCheck } from "@/hooks/usePrecheck";

export function StatStrip({ result }: { result: PreCheck }) {
  const tiles = [
    {
      label: "Denial risk prevented",
      value: money(result.at_risk),
      accent: result.at_risk > 0,
    },
    { label: "Plan pays", value: money(result.coverage.total_plan_pays), accent: false },
    { label: "Patient owes", value: money(result.coverage.total_patient_owes), accent: false },
  ];
  return (
    <div className="grid grid-cols-3 gap-3">
      {tiles.map((t) => (
        <Card key={t.label} className="gap-1 p-4">
          <p className="text-xs text-muted-foreground">{t.label}</p>
          <p
            className={`text-2xl font-semibold tabular-nums ${
              t.accent ? "text-teal-600 dark:text-teal-400" : ""
            }`}
          >
            {t.value}
          </p>
        </Card>
      ))}
    </div>
  );
}
