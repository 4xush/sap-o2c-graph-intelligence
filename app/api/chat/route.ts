import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";
import {
  assertSafeSelect,
  extractHighlightNodeIds,
  generateSqlPlan,
  streamFormattedAnswer,
} from "@/lib/grok";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface HistoryMsg {
  role: string;
  content: string;
}

export async function POST(request: NextRequest) {
  let body: { message?: string; history?: HistoryMsg[] };
  try {
    body = await request.json();
  } catch {
    return new Response(JSON.stringify({ error: "Invalid JSON" }), { status: 400 });
  }

  const message = body.message?.trim();
  const history = Array.isArray(body.history) ? body.history : [];
  if (!message) {
    return new Response(JSON.stringify({ error: "message is required" }), { status: 400 });
  }

  if (!process.env.GROQ_API_KEY && !process.env.XAI_API_KEY) {
    return new Response(
      JSON.stringify({
        error: "GROQ_API_KEY is not configured. Add it to .env.local",
      }),
      { status: 503 }
    );
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (obj: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      };

      try {
        const plan = await generateSqlPlan(
          message,
          history.map((h) => ({ role: h.role, content: h.content }))
        );

        if (!plan.is_relevant || !plan.sql) {
          send({
            type: "meta",
            sql: null,
            rowCount: 0,
            highlightNodes: [] as string[],
          });
          send({ type: "delta", text: plan.explanation });
          send({
            type: "done",
            answer: plan.explanation,
            sql: null,
            rowCount: 0,
            highlightNodes: [],
          });
          controller.close();
          return;
        }

        assertSafeSelect(plan.sql);
        const db = getDb();
        let rows: Record<string, unknown>[];
        try {
          rows = db.prepare(plan.sql).all() as Record<string, unknown>[];
        } catch (sqlErr) {
          const msg = `SQL execution error: ${String(sqlErr)}`;
          send({ type: "meta", sql: plan.sql, rowCount: 0, highlightNodes: [] });
          send({ type: "delta", text: msg });
          send({
            type: "done",
            answer: msg,
            sql: plan.sql,
            rowCount: 0,
            highlightNodes: [],
          });
          controller.close();
          return;
        }

        const capped = rows.slice(0, 50);
        const highlightNodes = extractHighlightNodeIds(capped);

        send({
          type: "meta",
          sql: plan.sql,
          rowCount: capped.length,
          highlightNodes,
        });

        const iterable = await streamFormattedAnswer(message, JSON.stringify(capped), capped.length);
        let fullAnswer = "";
        for await (const chunk of iterable) {
          fullAnswer += chunk;
          send({ type: "delta", text: chunk });
        }

        send({
          type: "done",
          answer: fullAnswer || "No narrative returned.",
          sql: plan.sql,
          rowCount: capped.length,
          highlightNodes,
        });
        controller.close();
      } catch (e) {
        const errText = e instanceof Error ? e.message : String(e);
        send({ type: "error", message: errText });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
