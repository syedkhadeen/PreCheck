import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import type { Predet } from "@/hooks/usePrecheck";

export function PredeterminationCard({
  predet,
  onApprove,
}: {
  predet: NonNullable<Predet>;
  onApprove: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldCheck className="h-4 w-4 text-teal-600 dark:text-teal-400" /> Predetermination
        </CardTitle>
        <CardDescription>
          Status:{" "}
          <Badge variant={predet.status === "approved" ? "default" : "secondary"}>
            {predet.status}
          </Badge>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <p className="text-sm text-muted-foreground">
          {String(predet.content?.narrative ?? "")}
        </p>
        {predet.status === "draft" && (
          <Button size="sm" onClick={() => onApprove(predet.id)}>
            <CheckCircle2 className="mr-2 h-4 w-4" /> Approve &amp; file
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
