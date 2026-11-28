import { Stethoscope } from "lucide-react";
import type { TP } from "@/hooks/usePrecheck";
import { NewPreCheckForm } from "./NewPreCheckForm";

const TRAP: Record<string, { label: string; dot: string }> = {
  "annual-max": { label: "Annual maximum", dot: "bg-amber-500" },
  downgrade: { label: "Composite downgrade", dot: "bg-blue-500" },
  "missing-tooth": { label: "Missing-tooth clause", dot: "bg-red-500" },
  predetermination: { label: "Predetermination", dot: "bg-teal-500" },
};

function trapOf(label: string) {
  const key = Object.keys(TRAP).find((k) => label.includes(k));
  return key ? TRAP[key] : { label, dot: "bg-stone-400" };
}

export function Sidebar({
  plans,
  selected,
  onSelect,
  onCreated,
}: {
  plans: TP[];
  selected: string;
  onSelect: (id: string) => void;
  onCreated: (id: string) => void;
}) {
  return (
    <aside className="flex flex-col gap-6 border-border bg-sidebar p-4 lg:h-screen lg:border-r">
      <div className="flex items-center gap-3 px-2 pt-1">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-600 text-white">
          <Stethoscope className="h-5 w-5" />
        </div>
        <div>
          <p className="font-semibold leading-tight">PreCheck</p>
          <p className="text-xs text-muted-foreground">Dental denial prevention</p>
        </div>
      </div>

      <div className="px-1">
        <NewPreCheckForm onCreated={onCreated} />
      </div>

      <nav className="flex flex-col gap-1">
        <p className="px-2 pb-1 text-xs font-medium text-muted-foreground">Treatment plans</p>
        {plans.map((p) => {
          const active = p.id === selected;
          const trap = trapOf(p.label);
          return (
            <button
              key={p.id}
              onClick={() => onSelect(p.id)}
              aria-current={active ? "true" : undefined}
              className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-left transition-colors ${
                active
                  ? "border-primary/30 bg-primary/10"
                  : "border-transparent hover:bg-muted"
              }`}
            >
              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${trap.dot}`} />
              <span className="min-w-0">
                <span className="block text-sm font-medium">{p.patient_name}</span>
                <span className="block text-xs text-muted-foreground">
                  {trap.label} · {p.payer}
                </span>
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}
