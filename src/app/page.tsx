"use client";

import { Activity, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ModeToggle } from "@/components/mode-toggle";
import { usePrecheck } from "@/hooks/usePrecheck";
import { Sidebar } from "@/components/precheck/Sidebar";
import { AgentActivity } from "@/components/precheck/AgentActivity";
import { ResultsPanel } from "@/components/precheck/ResultsPanel";

export default function Home() {
  const pc = usePrecheck();
  const current = pc.plans.find((p) => p.id === pc.selected);

  return (
    <div className="grid min-h-screen bg-background text-foreground lg:grid-cols-[260px_1fr]">
      <Sidebar
        plans={pc.plans}
        selected={pc.selected}
        onSelect={pc.setSelected}
        onCreated={async (id) => {
          await pc.refreshPlans();
          pc.setSelected(id);
        }}
      />

      <div className="flex min-h-screen flex-col">
        <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-border bg-card/80 px-6 py-3 backdrop-blur">
          <div className="min-w-0">
            {current ? (
              <>
                <h1 className="truncate text-base font-semibold leading-tight">
                  {current.patient_name}
                </h1>
                <p className="truncate text-xs text-muted-foreground">{current.payer}</p>
              </>
            ) : (
              <h1 className="text-base font-semibold text-muted-foreground">
                Select a treatment plan
              </h1>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ModeToggle />
            <Button
              onClick={pc.run}
              disabled={!pc.selected || pc.running}
              className="bg-teal-600 text-white hover:bg-teal-700"
            >
              {pc.running ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin motion-reduce:animate-none" />
                  Running
                </>
              ) : (
                <>
                  <Activity className="mr-2 h-4 w-4" /> Run pre-check
                </>
              )}
            </Button>
          </div>
        </header>

        <main className="grid flex-1 gap-5 p-6 lg:grid-cols-2">
          <AgentActivity steps={pc.steps} narrative={pc.narrative} streamRef={pc.streamRef} />
          <ResultsPanel result={pc.result} onApprove={pc.approve} />
        </main>
      </div>
    </div>
  );
}
