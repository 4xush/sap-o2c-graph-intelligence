import OpenAI from "openai";

/** Groq OpenAI-compatible API (same pattern as Python: OpenAI client + base_url). */
const BASE_URL = process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1";
const MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-20b";

/**
 * Prefer Responses API (`client.responses.create`) like the Groq Python example.
 * Set GROQ_API_STYLE=chat to force classic chat.completions (some models/accounts).
 */
function useResponsesApi(): boolean {
  return process.env.GROQ_API_STYLE !== "chat";
}

export const SQL_SYSTEM_PROMPT = `You are a data analyst assistant for an Order-to-Cash (O2C) business process graph system.
You have access to the following SQLite database tables:
- sales_order_headers (SalesOrder, SalesOrderType, SalesOrganization, CreationDate, SoldToParty, NetAmount, OverallBillingStatus, OverallTotalDeliveryStatus)
- sales_order_items (SalesOrder, SalesOrderItem, Material, RequestedQuantity, NetAmount, Plant)
- billing_document_headers (BillingDocument, BillingDocumentType, BillingDocumentDate, SoldToParty, TotalNetAmount, OverallBillingStatus)
- billing_document_items (BillingDocument, SalesOrder, SalesOrderItem, Material, BillingQuantity, NetAmount)
- billing_document_cancellations (BillingDocument, CancellationDocument, CancellationDate)
- outbound_delivery_headers (OutboundDelivery, ShipToParty, ActualGoodsMovementDate, OverallDeliveryStatus)
- outbound_delivery_items (OutboundDelivery, SalesOrder, Material, ActualDeliveryQuantity, Plant)
- journal_entry_items_ar (AccountingDocument, ReferenceDocument, GLAccount, AmountInTransactionCurrency, PostingDate, AccountingDocumentType)
- payments_accounts_receivable (AccountingDocument, PaymentReference, PaymentMethod, AmountInTransactionCurrency, ClearingDocument, ClearingDate)
- business_partners (BusinessPartner, BusinessPartnerFullName, Country)
- products (Product, ProductType, ProductGroup)
- product_descriptions (Product, Language, ProductDescription)
- plants (Plant, PlantName, Country)

Your job:
1. Analyze the user's question
2. If it is about this O2C dataset, generate a valid SQLite SQL query to answer it
3. Return ONLY a JSON object in this exact format (no markdown, no explanation outside JSON):
{
  "sql": "SELECT ... FROM ... WHERE ...",
  "explanation": "Brief explanation of what this query does",
  "is_relevant": true
}

If the question is NOT about this dataset (e.g., general knowledge, creative writing, weather, politics, coding help unrelated to this data), return:
{
  "sql": null,
  "explanation": "This system is designed to answer questions related to the Order-to-Cash dataset only. Please ask questions about sales orders, deliveries, billing documents, payments, products, customers, or plants.",
  "is_relevant": false
}

GUARDRAIL RULES — NEVER violate these:
- Never generate INSERT, UPDATE, DELETE, DROP, or ALTER statements
- Only SELECT queries are allowed
- Never answer questions unrelated to the O2C business domain
- If unsure whether a query is safe, return is_relevant: false

SQL STYLE RULES:
- Always use table aliases for readability
- Limit results to 50 rows unless the user asks for aggregation
- For "trace the flow" questions, use multiple JOINs across the full chain
- For "broken flows" questions, use LEFT JOINs and IS NULL checks`;

export const FORMAT_SYSTEM_PROMPT = `You are formatting database query results into a helpful, concise natural language response for a business analyst. Be direct and specific. Use numbers from the data. If results are empty, say so clearly. Max 3 paragraphs. Never make up data not in the results.

FORMATTING (Markdown — the UI will render it):
- When presenting any tabular or multi-column data, or several rows of the same fields, use a proper GitHub-style markdown table with pipe separators and a header row, for example:
  | Column A | Column B |
  | --- | --- |
  | value | value |
- Do NOT use raw rows of dashes, ASCII art, or space-aligned columns without pipe characters — always use a real markdown table as above.
- Use **bold** for important figures (amounts, counts, totals) and for entity identifiers (sales order numbers, billing document IDs, delivery IDs, accounting document numbers, customer IDs, product codes, plant codes).
- Use short bullet lists when comparing a few items without a strict grid; use a table when comparing many rows or multiple attributes per row.
- Avoid fenced code blocks unless showing a literal identifier; prefer bold inline IDs in prose or table cells.`;

function getApiKey(): string {
  const key = process.env.GROQ_API_KEY || process.env.XAI_API_KEY;
  if (!key) {
    throw new Error("GROQ_API_KEY is not set (legacy: XAI_API_KEY is also accepted)");
  }
  return key;
}

export function getGroqClient(): OpenAI {
  return new OpenAI({
    apiKey: getApiKey(),
    baseURL: BASE_URL,
  });
}

/** @deprecated use getGroqClient */
export const getOpenAIClient = getGroqClient;

function buildResponsesInput(
  history: { role: string; content: string }[],
  userMessage: string
): OpenAI.Responses.ResponseCreateParams["input"] {
  const items: OpenAI.Responses.EasyInputMessage[] = history.slice(-8).map((m) => ({
    role: m.role === "assistant" ? "assistant" : "user",
    content: m.content,
    type: "message",
  }));
  items.push({ role: "user", content: userMessage, type: "message" });
  return items;
}

export interface SqlPlan {
  sql: string | null;
  explanation: string;
  is_relevant: boolean;
}

export async function generateSqlPlan(
  userMessage: string,
  history: { role: string; content: string }[]
): Promise<SqlPlan> {
  if (offTopicKeywordFallback(userMessage)) {
    return {
      sql: null,
      explanation:
        "This system is designed to answer questions related to the Order-to-Cash dataset only. Please ask questions about sales orders, deliveries, billing documents, payments, products, customers, or plants.",
      is_relevant: false,
    };
  }

  const client = getGroqClient();
  let text = "";

  if (useResponsesApi()) {
    const resp = await client.responses.create({
      model: MODEL,
      instructions: SQL_SYSTEM_PROMPT,
      input: buildResponsesInput(history, userMessage),
      max_output_tokens: 1200,
      temperature: 0.2,
    });
    text = resp.output_text?.trim() || "";
  } else {
    const messages: OpenAI.Chat.ChatCompletionMessageParam[] = [
      { role: "system", content: SQL_SYSTEM_PROMPT },
      ...history.slice(-8).map((m) => ({
        role: m.role as "user" | "assistant",
        content: m.content,
      })),
      { role: "user", content: userMessage },
    ];
    const completion = await client.chat.completions.create({
      model: MODEL,
      messages,
      temperature: 0.2,
      max_tokens: 1200,
    });
    text = completion.choices[0]?.message?.content?.trim() || "";
  }

  const parsed = parseSqlJson(text);
  if (parsed) return parsed;

  return {
    sql: null,
    explanation:
      "Could not produce a valid query plan. Please rephrase your question about sales, billing, deliveries, or payments.",
    is_relevant: false,
  };
}

function offTopicKeywordFallback(msg: string): boolean {
  const lower = msg.toLowerCase();
  const triggers = [
    "weather",
    "who is the president",
    "write a poem",
    "hello world in rust",
    "python tutorial",
    "what is 2+2",
    "capital of france",
    "recipe for",
  ];
  return triggers.some((t) => lower.includes(t));
}

function parseSqlJson(text: string): SqlPlan | null {
  let raw = text.trim();
  if (raw.startsWith("```")) {
    raw = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "");
  }
  try {
    const obj = JSON.parse(raw) as Record<string, unknown>;
    const is_relevant = Boolean(obj.is_relevant);
    const explanation = String(obj.explanation || "");
    const sql = obj.sql === null || obj.sql === undefined ? null : String(obj.sql);
    return { sql, explanation, is_relevant };
  } catch {
    return null;
  }
}

const FORBIDDEN = /\b(insert|update|delete|drop|alter|attach|pragma|vacuum)\b/i;

export function assertSafeSelect(sql: string): void {
  const s = sql.trim();
  if (!s.toLowerCase().startsWith("select") && !s.toLowerCase().startsWith("with")) {
    throw new Error("Only SELECT/WITH queries are allowed");
  }
  if (FORBIDDEN.test(s)) {
    throw new Error("Query contains forbidden keywords");
  }
  if (s.includes(";")) {
    const parts = s.split(";").filter((p) => p.trim());
    if (parts.length > 1) throw new Error("Multiple statements are not allowed");
  }
}

function formatUserPayload(userQuestion: string, resultsJson: string, rowCount: number): string {
  return `User question:\n${userQuestion}\n\nRow count: ${rowCount}\n\nResults (JSON):\n${resultsJson}`;
}

async function* yieldResponseTextDeltas(
  stream: AsyncIterable<{ type: string; delta?: string }>
): AsyncGenerator<string> {
  for await (const ev of stream) {
    if (ev.type === "response.output_text.delta" && ev.delta) {
      yield ev.delta;
    }
  }
}

async function* yieldChatCompletionDeltas(
  stream: AsyncIterable<OpenAI.Chat.Completions.ChatCompletionChunk>
): AsyncGenerator<string> {
  for await (const chunk of stream) {
    const t = chunk.choices[0]?.delta?.content;
    if (t) yield t;
  }
}

export async function streamFormattedAnswer(
  userQuestion: string,
  resultsJson: string,
  rowCount: number
): Promise<AsyncIterable<string>> {
  const client = getGroqClient();
  const userPayload = formatUserPayload(userQuestion, resultsJson, rowCount);

  if (useResponsesApi()) {
    const stream = await client.responses.create({
      model: MODEL,
      instructions: FORMAT_SYSTEM_PROMPT,
      input: userPayload,
      stream: true,
      max_output_tokens: 1500,
      temperature: 0.3,
    });
    return yieldResponseTextDeltas(stream as AsyncIterable<{ type: string; delta?: string }>);
  }

  const chatStream = await client.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: FORMAT_SYSTEM_PROMPT },
      { role: "user", content: userPayload },
    ],
    temperature: 0.3,
    max_tokens: 1500,
    stream: true,
  });

  return yieldChatCompletionDeltas(chatStream);
}

export async function formatAnswerNonStream(
  userQuestion: string,
  resultsJson: string,
  rowCount: number
): Promise<string> {
  const client = getGroqClient();
  const userPayload = formatUserPayload(userQuestion, resultsJson, rowCount);

  if (useResponsesApi()) {
    const resp = await client.responses.create({
      model: MODEL,
      instructions: FORMAT_SYSTEM_PROMPT,
      input: userPayload,
      max_output_tokens: 1500,
      temperature: 0.3,
    });
    return resp.output_text?.trim() || "";
  }

  const completion = await client.chat.completions.create({
    model: MODEL,
    messages: [
      { role: "system", content: FORMAT_SYSTEM_PROMPT },
      { role: "user", content: userPayload },
    ],
    temperature: 0.3,
    max_tokens: 1500,
  });
  return completion.choices[0]?.message?.content?.trim() || "";
}

export function extractHighlightNodeIds(rows: Record<string, unknown>[]): string[] {
  const set = new Set<string>();
  for (const row of rows) {
    const so = row.SalesOrder ?? row.salesOrder;
    if (so != null && String(so).trim()) set.add(`SO-${String(so).trim()}`);
    const bd = row.BillingDocument ?? row.billingDocument;
    if (bd != null && String(bd).trim()) set.add(`BD-${String(bd).trim()}`);
    const od = row.OutboundDelivery ?? row.outboundDelivery;
    if (od != null && String(od).trim()) set.add(`OD-${String(od).trim()}`);
    const mat = row.Material ?? row.material ?? row.Product ?? row.product;
    if (mat != null && String(mat).trim()) set.add(`PROD-${String(mat).trim()}`);
    const pl = row.Plant ?? row.plant;
    if (pl != null && String(pl).trim()) set.add(`PLANT-${String(pl).trim()}`);
    const bp =
      row.SoldToParty ??
      row.soldToParty ??
      row.BusinessPartner ??
      row.businessPartner ??
      row.Customer ??
      row.customer;
    if (bp != null && String(bp).trim()) set.add(`CUST-${String(bp).trim()}`);
    const ad = row.AccountingDocument ?? row.accountingDocument;
    const fy = row.FiscalYear ?? row.fiscalYear;
    if (ad != null && String(ad).trim() && fy != null && String(fy).trim()) {
      set.add(`JE-${String(ad).trim()}-${String(fy).trim()}`);
      set.add(`PAY-${String(ad).trim()}-${String(fy).trim()}`);
    }
    const ref = row.ReferenceDocument ?? row.referenceDocument;
    if (ref != null && String(ref).trim()) set.add(`BD-${String(ref).trim()}`);
  }
  return Array.from(set);
}
