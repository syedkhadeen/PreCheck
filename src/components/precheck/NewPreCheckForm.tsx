"use client";

import { useEffect, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type Plan = { id: string; payer_name: string; plan_name: string };
type Procedure = { cdt_code: string; description: string; ucr_fee: number };
type Row = { cdt_code: string; tooth: string; fee: string };

const emptyRow: Row = { cdt_code: "", tooth: "", fee: "" };

export function NewPreCheckForm({ onCreated }: { onCreated: (id: string) => void }) {
  const [open, setOpen] = useState(false);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [procedures, setProcedures] = useState<Procedure[]>([]);
  const [name, setName] = useState("");
  const [planId, setPlanId] = useState("");
  const [missingTeeth, setMissingTeeth] = useState("");
  const [rows, setRows] = useState<Row[]>([{ ...emptyRow }]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    fetch("/api/plans").then((r) => r.json()).then((d) => setPlans(d.plans ?? []));
    fetch("/api/procedures").then((r) => r.json()).then((d) => setProcedures(d.procedures ?? []));
  }, [open]);

  function setRow(i: number, patch: Partial<Row>) {
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  }

  function pickCdt(i: number, cdt: string) {
    const proc = procedures.find((p) => p.cdt_code === cdt);
    setRow(i, { cdt_code: cdt, fee: proc ? String(proc.ucr_fee) : "" });
  }

  function reset() {
    setName("");
    setPlanId("");
    setMissingTeeth("");
    setRows([{ ...emptyRow }]);
  }

  async function submit() {
    const items = rows
      .filter((r) => r.cdt_code)
      .map((r) => ({
        cdt_code: r.cdt_code,
        tooth: r.tooth ? Number(r.tooth) : null,
        fee: Number(r.fee) || 0,
      }));
    const body = {
      patient_name: name.trim(),
      plan_id: planId,
      missing_teeth: missingTeeth
        .split(",")
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n > 0),
      items,
    };

    setSaving(true);
    try {
      const res = await fetch("/api/treatment-plans", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Create failed");
      toast.success("Treatment plan created");
      onCreated(data.id);
      reset();
      setOpen(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger render={<Button variant="outline" size="sm" className="w-full" />}>
        <Plus className="mr-2 h-4 w-4" /> New pre-check
      </DialogTrigger>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>New pre-check</DialogTitle>
          <DialogDescription>
            Enter a patient, pick their plan, and add the proposed procedures.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="name">Patient name</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Jane Doe" />
          </div>

          <div className="space-y-1.5">
            <Label>Plan</Label>
            <Select value={planId} onValueChange={(v) => setPlanId(v ?? "")}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select payer plan">
                  {(value: string) => {
                    const p = plans.find((x) => x.id === value);
                    return p ? `${p.payer_name} · ${p.plan_name}` : "Select payer plan";
                  }}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                {plans.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.payer_name} · {p.plan_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="missing">Missing teeth (optional, comma-separated)</Label>
            <Input
              id="missing"
              value={missingTeeth}
              onChange={(e) => setMissingTeeth(e.target.value)}
              placeholder="e.g. 19"
            />
          </div>

          <div className="space-y-2">
            <Label>Procedures</Label>
            {rows.map((row, i) => (
              <div key={i} className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <Select value={row.cdt_code} onValueChange={(v) => pickCdt(i, v ?? "")}>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="CDT code" />
                    </SelectTrigger>
                    <SelectContent>
                      {procedures.map((p) => (
                        <SelectItem key={p.cdt_code} value={p.cdt_code}>
                          {p.cdt_code} · {p.description}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Input
                  className="w-16"
                  value={row.tooth}
                  onChange={(e) => setRow(i, { tooth: e.target.value })}
                  placeholder="Tooth"
                  inputMode="numeric"
                  aria-label="Tooth"
                />
                <Input
                  className="w-24"
                  value={row.fee}
                  onChange={(e) => setRow(i, { fee: e.target.value })}
                  placeholder="Fee"
                  inputMode="decimal"
                  aria-label="Fee"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Remove procedure"
                  onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}
                  disabled={rows.length === 1}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRows((rs) => [...rs, { ...emptyRow }])}
            >
              <Plus className="mr-2 h-4 w-4" /> Add procedure
            </Button>
          </div>
        </div>

        <DialogFooter>
          <Button
            onClick={submit}
            disabled={saving}
            className="bg-teal-600 text-white hover:bg-teal-700"
          >
            {saving ? "Creating…" : "Create & select"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
