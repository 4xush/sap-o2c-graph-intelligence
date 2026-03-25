import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { parseNodeId } from "@/lib/graph";

export const runtime = "nodejs";

function connectionCount(db: ReturnType<typeof getDb>, graphId: string): number {
  const parsed = parseNodeId(graphId);
  if (!parsed) return 0;
  const { type, keys } = parsed;
  try {
    if (type === "SalesOrder") {
      const so = keys.SalesOrder;
      const a =
        (db
          .prepare(`SELECT COUNT(*) as c FROM billing_document_items WHERE SalesOrder = ?`)
          .get(so) as { c: number }).c +
        (db
          .prepare(`SELECT COUNT(*) as c FROM outbound_delivery_items WHERE SalesOrder = ?`)
          .get(so) as { c: number }).c;
      return a;
    }
    if (type === "BillingDocument") {
      const bd = keys.BillingDocument;
      return (
        db.prepare(`SELECT COUNT(*) as c FROM billing_document_items WHERE BillingDocument = ?`).get(bd) as {
          c: number;
        }
      ).c;
    }
    if (type === "OutboundDelivery") {
      const od = keys.OutboundDelivery;
      return (
        db.prepare(`SELECT COUNT(*) as c FROM outbound_delivery_items WHERE OutboundDelivery = ?`).get(od) as {
          c: number;
        }
      ).c;
    }
    if (type === "JournalEntry") {
      return (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM journal_entry_items_ar WHERE AccountingDocument = ? AND FiscalYear = ?`
          )
          .get(keys.AccountingDocument, keys.FiscalYear) as { c: number }
      ).c;
    }
    if (type === "Payment") {
      return (
        db
          .prepare(
            `SELECT COUNT(*) as c FROM payments_accounts_receivable WHERE AccountingDocument = ? AND FiscalYear = ?`
          )
          .get(keys.AccountingDocument, keys.FiscalYear) as { c: number }
      ).c;
    }
    if (type === "Customer") {
      return (
        db.prepare(`SELECT COUNT(*) as c FROM sales_order_headers WHERE SoldToParty = ?`).get(keys.BusinessPartner) as {
          c: number;
        }
      ).c;
    }
    if (type === "Product") {
      const p = keys.Product;
      const a =
        (db.prepare(`SELECT COUNT(*) as c FROM sales_order_items WHERE Material = ?`).get(p) as { c: number }).c +
        (db.prepare(`SELECT COUNT(*) as c FROM billing_document_items WHERE Material = ?`).get(p) as { c: number }).c +
        (db.prepare(`SELECT COUNT(*) as c FROM outbound_delivery_items WHERE Material = ?`).get(p) as { c: number }).c;
      return a;
    }
    if (type === "Plant") {
      return (
        db.prepare(`SELECT COUNT(*) as c FROM outbound_delivery_items WHERE Plant = ?`).get(keys.Plant) as {
          c: number;
        }
      ).c;
    }
  } catch {
    return 0;
  }
  return 0;
}

export async function GET(
  _request: NextRequest,
  context: { params: { id: string } }
) {
  const rawId = context.params.id;
  const graphId = decodeURIComponent(rawId);
  const parsed = parseNodeId(graphId);
  if (!parsed) {
    return NextResponse.json({ error: "Unknown node id format" }, { status: 404 });
  }

  const db = getDb();
  const { type, keys } = parsed;
  let table = "";
  let row: Record<string, unknown> | undefined;

  try {
    if (type === "SalesOrder") {
      table = "sales_order_headers";
      row = db.prepare(`SELECT * FROM sales_order_headers WHERE SalesOrder = ?`).get(keys.SalesOrder) as Record<
        string,
        unknown
      >;
    } else if (type === "BillingDocument") {
      table = "billing_document_headers";
      row = db
        .prepare(`SELECT * FROM billing_document_headers WHERE BillingDocument = ?`)
        .get(keys.BillingDocument) as Record<string, unknown>;
    } else if (type === "OutboundDelivery") {
      table = "outbound_delivery_headers";
      row = db
        .prepare(`SELECT * FROM outbound_delivery_headers WHERE OutboundDelivery = ?`)
        .get(keys.OutboundDelivery) as Record<string, unknown>;
    } else if (type === "JournalEntry") {
      table = "journal_entry_items_ar";
      row = db
        .prepare(
          `SELECT * FROM journal_entry_items_ar WHERE AccountingDocument = ? AND FiscalYear = ? LIMIT 1`
        )
        .get(keys.AccountingDocument, keys.FiscalYear) as Record<string, unknown>;
    } else if (type === "Payment") {
      table = "payments_accounts_receivable";
      row = db
        .prepare(
          `SELECT * FROM payments_accounts_receivable WHERE AccountingDocument = ? AND FiscalYear = ? LIMIT 1`
        )
        .get(keys.AccountingDocument, keys.FiscalYear) as Record<string, unknown>;
    } else if (type === "Customer") {
      table = "business_partners";
      row = db
        .prepare(`SELECT * FROM business_partners WHERE BusinessPartner = ?`)
        .get(keys.BusinessPartner) as Record<string, unknown>;
    } else if (type === "Product") {
      table = "products";
      row = db.prepare(`SELECT * FROM products WHERE Product = ?`).get(keys.Product) as Record<string, unknown>;
    } else if (type === "Plant") {
      table = "plants";
      row = db.prepare(`SELECT * FROM plants WHERE Plant = ?`).get(keys.Plant) as Record<string, unknown>;
    }

    if (!row) {
      return NextResponse.json({ error: "Node not found" }, { status: 404 });
    }

    const connections = connectionCount(db, graphId);
    const displayType = type.replace(/([A-Z])/g, " $1").trim();

    return NextResponse.json({
      id: graphId,
      type: displayType,
      entityType: type,
      table,
      fields: row,
      connections,
    });
  } catch (e) {
    console.error(e);
    return NextResponse.json({ error: "Failed to load node" }, { status: 500 });
  }
}
