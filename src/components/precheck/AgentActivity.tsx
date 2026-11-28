import type { RefObject } from "react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Activity } from "lucide-react";
import type { Step } from "@/hooks/usePrecheck";

const TOOL_LABEL: Record<string, string> = {
  get_patient_plan: "Loading patient + plan",
  predict_coverage: "Computing coverage",
  scan_denial_risks: "Scanning denial traps",
  retrieve_plan_rules: "Retrieving plan policy (RAG)",
  draft_predetermination: "Drafting predetermination",
};

export function AgentActivity({
  steps,
  narrative,
  streamRef,
}: {
  steps: Step[];
  narrative: string;
  streamRef: RefObject<HTMLDivElement | null>;
}) {
  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity className="h-4 w-4 text-teal-600 dark:text-teal-400" /> Agent activity
        </CardTitle>
        <CardDescription>Every tool call, logged as an audit trail</CardDescription>
      </CardHeader>
      <CardContent>
        <div ref={streamRef} className="h-[460px] overflow-y-auto pr-3">
          {steps.length === 0 && !narrative && (
            <p className="text-sm text-muted-foreground">
              Run a pre-check to watch the Deep Agent plan, call tools, and verify.
            </p>
          )}
          <ol className="space-y-2">
            {steps.map((s, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <Badge
                  variant={s.step_type === "tool_call" ? "default" : "secondary"}
                  className="mt-0.5 shrink-0"
                >
                  {s.step_type === "tool_call" ? "call" : "result"}
                </Badge>
                <div className="min-w-0">
                  <span className="font-medium">{TOOL_LABEL[s.name ?? ""] ?? s.name}</span>
                  {s.step_type === "tool_result" && (
                    <pre className="mt-1 max-h-24 overflow-auto rounded bg-muted p-2 text-[11px] text-muted-foreground">
                      {JSON.stringify(s.content, null, 2).slice(0, 600)}
                    </pre>
                  )}
                </div>
              </li>
            ))}
          </ol>
          {narrative && (
            <>
              <Separator className="my-3" />
              <div className="whitespace-pre-wrap text-sm leading-relaxed">{narrative}</div>
            </>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
