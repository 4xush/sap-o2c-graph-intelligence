# Order to Cash Graph Explorer

## Architecture Decisions

### Database Choice: SQLite

Chose SQLite over PostgreSQL for zero-config local deployment. better-sqlite3 gives synchronous access perfect for Next.js API routes. The dataset fits comfortably in memory for fast JOINs.

### Graph Representation

Built an in-memory graph from SQL queries rather than a dedicated graph DB (Neo4j/ArangoDB) because:

- The relationships are well-defined and don't require traversal algorithms at query time
- SQL JOINs are sufficient for 2-3 hop traversals in this dataset size
- Keeps the stack simple for the demo scope

### LLM Prompting Strategy

Two-stage prompting:

1. **SQL Generation**: System prompt includes full schema, guardrails, and output format (JSON). Groq (OpenAI-compatible SDK) generates SQLite-compatible SQL via the Responses API by default (`client.responses.create`), or `chat.completions` if you set `GROQ_API_STYLE=chat`.
2. **Result Narration**: Raw SQL results passed to a second call for business-friendly explanation.

Chose JSON-only output format to ensure reliable parsing without markdown stripping.

### Guardrails

- Schema-aware prompting (model only knows about O2C tables)
- `is_relevant` flag for domain filtering
- SQL whitelist (SELECT / WITH only; forbidden keywords rejected)
- Result count limiting (max 50 rows returned to the model)
- Keyword detection fallback for clearly off-topic queries

## Setup

```bash
npm install
# Copy .env.example to .env.local and set GROQ_API_KEY (from https://console.groq.com)
cp .env.example .env.local
npm run seed        # ingest CSV/JSONL files from ./data into SQLite
npm run dev         # start the app at http://localhost:3000
```

If `npm run seed` fails with a missing `better_sqlite3.node` binding, rebuild the addon (parallel builds occasionally fail on some systems):

```bash
cd node_modules/better-sqlite3 && rm -rf build && npx node-gyp rebuild -j1
```

### Data layout

Place SAP extract folders under `./data/` using the names expected by the seed script (for example `sales_order_headers`, `billing_document_items`). The seeder reads `.csv` and `.jsonl` files in each folder and maps them to SQLite tables.

## Deploy notes

Vercel serverless deployments do not provide a durable local SQLite file. For production-like hosting, use **Railway** or **Render** with a persistent volume for `o2c.db`, or demo locally and expose with **ngrok**.

## AI Coding Session

Built with Cursor AI using Claude Sonnet. Session logs: [cursor-session.md](./cursor-session.md)
