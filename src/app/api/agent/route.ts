import { randomUUID } from "node:crypto";
import { logStep } from "@/lib/dental/db";
import { allow, clientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function toText(v: unknown): string {
  if (typeof v === "string") return v;
  if (v && typeof v === "object") {
    const content = (v as { content?: unknown }).content;
    if (typeof content === "string") return content;
  }
  return JSON.stringify(v ?? "");
}

export async function POST(req: Request) {
  if (!allow(clientIp(req), 5, 60_000)) {
    return new Response(JSON.stringify({ error: "Rate limit: 5 runs per minute" }), {
      status: 429,
      headers: { "content-type": "application/json" },
    });
  }
  const { treatment_plan_id } = (await req.json()) as { treatment_plan_id?: string };
  if (!treatment_plan_id) {
    return new Response(JSON.stringify({ error: "treatment_plan_id required" }), {
      status: 400,
      headers: { "content-type": "application/json" },
    });
  }

  const runId = randomUUID();
  let agent: ReturnType<typeof import("@/lib/agent/agent").getAgent>;
  try {
    const mod = await import("@/lib/agent/agent");
    agent = mod.getAgent();
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.stack ?? err.message : String(err) }),
      { status: 500, headers: { "content-type": "application/json" } },
    );
  }
  const encoder = new TextEncoder();
  let seq = 0;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: unknown) =>
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(obj)}\n\n`));

      send({ type: "run", run_id: runId, treatment_plan_id });

      try {
        const events = agent.streamEvents(
          {
            messages: [
              {
                role: "user",
                content: `Run a full pre-check for treatment_plan_id = ${treatment_plan_id}. Use your tools and follow your workflow, then give the front-desk summary.`,
              },
            ],
          },
          { version: "v2", recursionLimit: 50 },
        );

        for await (const ev of events) {
          if (ev.event === "on_tool_start") {
            seq += 1;
            const step = {
              run_id: runId,
              treatment_plan_id,
              seq,
              step_type: "tool_call",
              name: ev.name,
              content: { input: ev.data?.input },
            };
            void logStep(step);
            send({ type: "step", ...step });
          } else if (ev.event === "on_tool_end") {
            seq += 1;
            let output: unknown = toText(ev.data?.output);
            try {
              output = JSON.parse(output as string);
            } catch {
              /* leave as string */
            }
            const step = {
              run_id: runId,
              treatment_plan_id,
              seq,
              step_type: "tool_result",
              name: ev.name,
              content: { output },
            };
            void logStep(step);
            send({ type: "step", ...step });
          } else if (ev.event === "on_chat_model_stream") {
            const chunk = toText(ev.data?.chunk);
            if (chunk) send({ type: "token", text: chunk });
          }
        }

        send({ type: "done", run_id: runId, treatment_plan_id });
      } catch (err) {
        send({ type: "error", message: err instanceof Error ? err.message : String(err) });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-transform",
      connection: "keep-alive",
    },
  });
}
