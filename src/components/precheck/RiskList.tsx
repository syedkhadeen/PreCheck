import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import type { RiskFlag } from "@/lib/dental/types";

const sevColor: Record<RiskFlag["severity"], string> = {
  high: "border-red-300 bg-red-50 text-red-900 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200",
  medium:
    "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200",
  info: "border-sky-300 bg-sky-50 text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200",
};

export function RiskList({ risks }: { risks: RiskFlag[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" /> Denial risks
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {risks.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-teal-600 dark:text-teal-400">
            <CheckCircle2 className="h-4 w-4" /> No denial traps detected.
          </p>
        ) : (
          risks.map((r, i) => (
            <div key={i} className={`rounded-lg border p-3 text-sm ${sevColor[r.severity]}`}>
              <div className="flex items-center justify-between">
                <span className="font-semibold">{r.title}</span>
                <Badge variant="outline" className="shrink-0 text-xs capitalize">
                  {r.severity}
                </Badge>
              </div>
              <p className="mt-1">{r.explanation}</p>
              <p className="mt-1 text-xs opacity-80">
                <span className="font-medium">Affected:</span> {r.affected.join(", ")}
              </p>
              <p className="mt-1 text-xs">
                <span className="font-medium">Do:</span> {r.recommendation}
              </p>
            </div>
          ))
        )}
      </CardContent>
    </Card>
  );
}
