import { Card, CardContent } from "@/components/ui/card";
import { StatStrip } from "./StatStrip";
import { CostSheet } from "./CostSheet";
import { RiskList } from "./RiskList";
import { PredeterminationCard } from "./PredeterminationCard";
import type { PreCheck } from "@/hooks/usePrecheck";

export function ResultsPanel({
  result,
  onApprove,
}: {
  result: PreCheck | null;
  onApprove: (id: string) => void;
}) {
  if (!result) {
    return (
      <Card className="h-fit">
        <CardContent className="py-10 text-center text-sm text-muted-foreground">
          Results appear here after a pre-check runs.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <StatStrip result={result} />
      <CostSheet result={result} />
      <RiskList risks={result.risks} />
      {result.predetermination && (
        <PredeterminationCard predet={result.predetermination} onApprove={onApprove} />
      )}
    </div>
  );
}
