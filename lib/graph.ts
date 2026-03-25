import type Database from "better-sqlite3";
import { getDb } from "./db";

export type GraphNodeType =
  | "SalesOrder"
  | "BillingDocument"
  | "OutboundDelivery"
  | "JournalEntry"
  | "Payment"
  | "Customer"
  | "Product"
  | "Plant";

export const NODE_COLORS: Record<GraphNodeType, string> = {
  SalesOrder: "#3B82F6",
  BillingDocument: "#8B5CF6",
  OutboundDelivery: "#F59E0B",
  JournalEntry: "#10B981",
  Payment: "#06B6D4",
  Customer: "#EC4899",
  Product: "#EF4444",
  Plant: "#6366F1",
};

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  color: string;
  val: number;
}

export interface GraphLink {
  source: string;
  target: string;
  type: string;
}

export interface GraphData {
  nodes: GraphNode[];
  links: GraphLink[];
}

const MAX_NODES = 500;
const TOP_SO = 100;

function idSalesOrder(so: string) {
  return `SO-${so}`;
}
function idBilling(bd: string) {
  return `BD-${bd}`;
}
function idOutbound(od: string) {
  return `OD-${od}`;
}
function idJournal(ad: string, fy: string) {
  return `JE-${ad}-${fy}`;
}
function idPayment(ad: string, fy: string) {
  return `PAY-${ad}-${fy}`;
}
function idCustomer(bp: string) {
  return `CUST-${bp}`;
}
function idProduct(p: string) {
  return `PROD-${p}`;
}
function idPlant(pl: string) {
  return `PLANT-${pl}`;
}

export function parseNodeId(
  graphId: string
): { type: GraphNodeType; keys: Record<string, string> } | null {
  if (graphId.startsWith("SO-"))
    return { type: "SalesOrder", keys: { SalesOrder: graphId.slice(3) } };
  if (graphId.startsWith("BD-"))
    return { type: "BillingDocument", keys: { BillingDocument: graphId.slice(3) } };
  if (graphId.startsWith("OD-"))
    return { type: "OutboundDelivery", keys: { OutboundDelivery: graphId.slice(3) } };
  if (graphId.startsWith("CUST-"))
    return { type: "Customer", keys: { BusinessPartner: graphId.slice(5) } };
  if (graphId.startsWith("PROD-"))
    return { type: "Product", keys: { Product: graphId.slice(5) } };
  if (graphId.startsWith("PLANT-"))
    return { type: "Plant", keys: { Plant: graphId.slice(6) } };
  if (graphId.startsWith("JE-")) {
    const rest = graphId.slice(3);
    const lastDash = rest.lastIndexOf("-");
    if (lastDash <= 0) return null;
    const fy = rest.slice(lastDash + 1);
    const ad = rest.slice(0, lastDash);
    return { type: "JournalEntry", keys: { AccountingDocument: ad, FiscalYear: fy } };
  }
  if (graphId.startsWith("PAY-")) {
    const rest = graphId.slice(4);
    const lastDash = rest.lastIndexOf("-");
    if (lastDash <= 0) return null;
    const fy = rest.slice(lastDash + 1);
    const ad = rest.slice(0, lastDash);
    return { type: "Payment", keys: { AccountingDocument: ad, FiscalYear: fy } };
  }
  return null;
}

function neighborsForNode(db: Database.Database, graphId: string): string[] {
  const parsed = parseNodeId(graphId);
  if (!parsed) return [];
  const out = new Set<string>();
  const { type, keys } = parsed;

  if (type === "SalesOrder") {
    const so = keys.SalesOrder;
    const bds = db
      .prepare(
        `SELECT DISTINCT BillingDocument FROM billing_document_items WHERE SalesOrder = ?`
      )
      .all(so) as { BillingDocument: string }[];
    bds.forEach((r) => out.add(idBilling(r.BillingDocument)));
    const ods = db
      .prepare(
        `SELECT DISTINCT OutboundDelivery FROM outbound_delivery_items WHERE SalesOrder = ?`
      )
      .all(so) as { OutboundDelivery: string }[];
    ods.forEach((r) => out.add(idOutbound(r.OutboundDelivery)));
    const h = db
      .prepare(`SELECT SoldToParty FROM sales_order_headers WHERE SalesOrder = ?`)
      .get(so) as { SoldToParty: string } | undefined;
    if (h?.SoldToParty) out.add(idCustomer(h.SoldToParty));
    const mats = db
      .prepare(`SELECT DISTINCT Material FROM sales_order_items WHERE SalesOrder = ?`)
      .all(so) as { Material: string }[];
    mats.forEach((m) => {
      if (m.Material) out.add(idProduct(m.Material));
    });
  }

  if (type === "BillingDocument") {
    const bd = keys.BillingDocument;
    const sos = db
      .prepare(`SELECT DISTINCT SalesOrder FROM billing_document_items WHERE BillingDocument = ?`)
      .all(bd) as { SalesOrder: string }[];
    sos.forEach((r) => out.add(idSalesOrder(r.SalesOrder)));
    const jes = db
      .prepare(
        `SELECT DISTINCT AccountingDocument, FiscalYear FROM journal_entry_items_ar WHERE ReferenceDocument = ?`
      )
      .all(bd) as { AccountingDocument: string; FiscalYear: string }[];
    jes.forEach((j) => out.add(idJournal(j.AccountingDocument, j.FiscalYear)));
    const accts = jes.map((j) => j.AccountingDocument);
    if (accts.length) {
      const placeholders = accts.map(() => "?").join(",");
      const pays = db
        .prepare(
          `SELECT DISTINCT AccountingDocument, FiscalYear FROM payments_accounts_receivable WHERE AccountingDocument IN (${placeholders})`
        )
        .all(...accts) as { AccountingDocument: string; FiscalYear: string }[];
      pays.forEach((p) => out.add(idPayment(p.AccountingDocument, p.FiscalYear)));
    }
    const mats = db
      .prepare(`SELECT DISTINCT Material FROM billing_document_items WHERE BillingDocument = ?`)
      .all(bd) as { Material: string }[];
    mats.forEach((m) => {
      if (m.Material) out.add(idProduct(m.Material));
    });
  }

  if (type === "OutboundDelivery") {
    const od = keys.OutboundDelivery;
    const sos = db
      .prepare(`SELECT DISTINCT SalesOrder FROM outbound_delivery_items WHERE OutboundDelivery = ?`)
      .all(od) as { SalesOrder: string }[];
    sos.forEach((r) => out.add(idSalesOrder(r.SalesOrder)));
    const items = db
      .prepare(
        `SELECT DISTINCT Material, Plant FROM outbound_delivery_items WHERE OutboundDelivery = ?`
      )
      .all(od) as { Material: string; Plant: string }[];
    items.forEach((i) => {
      if (i.Material) out.add(idProduct(i.Material));
      if (i.Plant) out.add(idPlant(i.Plant));
    });
  }

  if (type === "JournalEntry") {
    const ad = keys.AccountingDocument;
    const fy = keys.FiscalYear;
    const refs = db
      .prepare(
        `SELECT DISTINCT ReferenceDocument FROM journal_entry_items_ar WHERE AccountingDocument = ? AND FiscalYear = ?`
      )
      .all(ad, fy) as { ReferenceDocument: string }[];
    refs.forEach((r) => {
      if (r.ReferenceDocument) out.add(idBilling(r.ReferenceDocument));
    });
  }

  if (type === "Payment") {
    const ad = keys.AccountingDocument;
    const fy = keys.FiscalYear;
    const jes = db
      .prepare(
        `SELECT DISTINCT ReferenceDocument FROM journal_entry_items_ar WHERE AccountingDocument = ? AND FiscalYear = ?`
      )
      .all(ad, fy) as { ReferenceDocument: string }[];
    jes.forEach((r) => {
      if (r.ReferenceDocument) out.add(idBilling(r.ReferenceDocument));
    });
  }

  if (type === "Customer") {
    const bp = keys.BusinessPartner;
    const sos = db
      .prepare(`SELECT SalesOrder FROM sales_order_headers WHERE SoldToParty = ?`)
      .all(bp) as { SalesOrder: string }[];
    sos.forEach((r) => out.add(idSalesOrder(r.SalesOrder)));
  }

  if (type === "Product") {
    const prod = keys.Product;
    const soRows = db
      .prepare(`SELECT DISTINCT SalesOrder FROM sales_order_items WHERE Material = ?`)
      .all(prod) as { SalesOrder: string }[];
    soRows.forEach((r) => out.add(idSalesOrder(r.SalesOrder)));
    const bdRows = db
      .prepare(`SELECT DISTINCT BillingDocument FROM billing_document_items WHERE Material = ?`)
      .all(prod) as { BillingDocument: string }[];
    bdRows.forEach((r) => out.add(idBilling(r.BillingDocument)));
    const odRows = db
      .prepare(`SELECT DISTINCT OutboundDelivery FROM outbound_delivery_items WHERE Material = ?`)
      .all(prod) as { OutboundDelivery: string }[];
    odRows.forEach((r) => out.add(idOutbound(r.OutboundDelivery)));
  }

  if (type === "Plant") {
    const pl = keys.Plant;
    const odRows = db
      .prepare(`SELECT DISTINCT OutboundDelivery FROM outbound_delivery_items WHERE Plant = ?`)
      .all(pl) as { OutboundDelivery: string }[];
    odRows.forEach((r) => out.add(idOutbound(r.OutboundDelivery)));
  }

  out.delete(graphId);
  return Array.from(out);
}

function buildEdgesForNodeSet(db: Database.Database, nodeIds: Set<string>): GraphLink[] {
  const links: GraphLink[] = [];
  const has = (id: string) => nodeIds.has(id);

  const sos = Array.from(nodeIds)
    .filter((id) => id.startsWith("SO-"))
    .map((id) => id.slice(3));
  const bds = Array.from(nodeIds)
    .filter((id) => id.startsWith("BD-"))
    .map((id) => id.slice(3));
  const ods = Array.from(nodeIds)
    .filter((id) => id.startsWith("OD-"))
    .map((id) => id.slice(3));

  if (sos.length) {
    const ph = sos.map(() => "?").join(",");
    const rows = db
      .prepare(
        `SELECT DISTINCT SalesOrder, BillingDocument FROM billing_document_items WHERE SalesOrder IN (${ph})`
      )
      .all(...sos) as { SalesOrder: string; BillingDocument: string }[];
    for (const r of rows) {
      const s = idSalesOrder(r.SalesOrder);
      const t = idBilling(r.BillingDocument);
      if (has(s) && has(t)) links.push({ source: s, target: t, type: "HAS_BILLING" });
    }
    const odRows = db
      .prepare(
        `SELECT DISTINCT SalesOrder, OutboundDelivery FROM outbound_delivery_items WHERE SalesOrder IN (${ph})`
      )
      .all(...sos) as { SalesOrder: string; OutboundDelivery: string }[];
    for (const r of odRows) {
      const s = idSalesOrder(r.SalesOrder);
      const t = idOutbound(r.OutboundDelivery);
      if (has(s) && has(t)) links.push({ source: s, target: t, type: "HAS_DELIVERY" });
    }
    const hRows = db
      .prepare(`SELECT SalesOrder, SoldToParty FROM sales_order_headers WHERE SalesOrder IN (${ph})`)
      .all(...sos) as { SalesOrder: string; SoldToParty: string }[];
    for (const r of hRows) {
      if (!r.SoldToParty) continue;
      const s = idSalesOrder(r.SalesOrder);
      const t = idCustomer(r.SoldToParty);
      if (has(s) && has(t)) links.push({ source: s, target: t, type: "SOLD_TO" });
    }
    const siRows = db
      .prepare(
        `SELECT DISTINCT SalesOrder, Material FROM sales_order_items WHERE SalesOrder IN (${ph}) AND Material IS NOT NULL AND Material != ''`
      )
      .all(...sos) as { SalesOrder: string; Material: string }[];
    for (const r of siRows) {
      const s = idSalesOrder(r.SalesOrder);
      const t = idProduct(r.Material);
      if (has(s) && has(t)) links.push({ source: s, target: t, type: "ORDER_PRODUCT" });
    }
  }

  if (bds.length) {
    const ph = bds.map(() => "?").join(",");
    const jeRows = db
      .prepare(
        `SELECT DISTINCT ReferenceDocument, AccountingDocument, FiscalYear FROM journal_entry_items_ar WHERE ReferenceDocument IN (${ph})`
      )
      .all(...bds) as {
        ReferenceDocument: string;
        AccountingDocument: string;
        FiscalYear: string;
      }[];
    for (const r of jeRows) {
      const s = idBilling(r.ReferenceDocument);
      const t = idJournal(r.AccountingDocument, r.FiscalYear);
      if (has(s) && has(t)) links.push({ source: s, target: t, type: "POSTS_TO_JE" });
    }
    const accts = Array.from(new Set(jeRows.map((j) => `${j.AccountingDocument}|${j.FiscalYear}`)));
    if (accts.length) {
      const conditions = accts
        .map(() => "(AccountingDocument = ? AND FiscalYear = ?)")
        .join(" OR ");
      const flat = accts.flatMap((k) => {
        const [a, f] = k.split("|");
        return [a, f];
      });
      const payRows = db
        .prepare(
          `SELECT DISTINCT AccountingDocument, FiscalYear FROM payments_accounts_receivable WHERE ${conditions}`
        )
        .all(...flat) as { AccountingDocument: string; FiscalYear: string }[];
      const bdToAcct = new Map<string, Set<string>>();
      for (const j of jeRows) {
        const key = `${j.AccountingDocument}|${j.FiscalYear}`;
        if (!bdToAcct.has(j.ReferenceDocument)) bdToAcct.set(j.ReferenceDocument, new Set());
        bdToAcct.get(j.ReferenceDocument)!.add(key);
      }
      for (const p of payRows) {
        const pk = `${p.AccountingDocument}|${p.FiscalYear}`;
        for (const [bd, set] of bdToAcct) {
          if (set.has(pk)) {
            const s = idBilling(bd);
            const t = idPayment(p.AccountingDocument, p.FiscalYear);
            if (has(s) && has(t)) links.push({ source: s, target: t, type: "HAS_PAYMENT" });
          }
        }
      }
    }
    const biRows = db
      .prepare(
        `SELECT DISTINCT BillingDocument, Material FROM billing_document_items WHERE BillingDocument IN (${ph}) AND Material IS NOT NULL AND Material != ''`
      )
      .all(...bds) as { BillingDocument: string; Material: string }[];
    for (const r of biRows) {
      const s = idBilling(r.BillingDocument);
      const t = idProduct(r.Material);
      if (has(s) && has(t)) links.push({ source: s, target: t, type: "BILLING_PRODUCT" });
    }
  }

  if (ods.length) {
    const ph = ods.map(() => "?").join(",");
    const oiRows = db
      .prepare(
        `SELECT DISTINCT OutboundDelivery, Material, Plant FROM outbound_delivery_items WHERE OutboundDelivery IN (${ph})`
      )
      .all(...ods) as { OutboundDelivery: string; Material: string; Plant: string }[];
    for (const r of oiRows) {
      const s = idOutbound(r.OutboundDelivery);
      if (r.Material) {
        const t = idProduct(r.Material);
        if (has(s) && has(t)) links.push({ source: s, target: t, type: "DELIVERY_PRODUCT" });
      }
      if (r.Plant) {
        const t = idPlant(r.Plant);
        if (has(s) && has(t)) links.push({ source: s, target: t, type: "DELIVERY_PLANT" });
      }
    }
  }

  const seen = new Set<string>();
  return links.filter((l) => {
    const k = `${l.source}|${l.target}|${l.type}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function nodeMeta(id: string): { type: GraphNodeType; label: string; color: string } | null {
  const p = parseNodeId(id);
  if (!p) return null;
  const label =
    p.type === "JournalEntry"
      ? `JE ${p.keys.AccountingDocument}`
      : p.type === "Payment"
        ? `Pay ${p.keys.AccountingDocument}`
        : id.replace(/^([A-Z]+)-/, "").slice(0, 12);
  return { type: p.type, label, color: NODE_COLORS[p.type] };
}

export function buildSubgraphAround(db: Database.Database, centerId: string, hops: number): GraphData {
  let frontier = new Set<string>([centerId]);
  const all = new Set<string>(frontier);
  for (let h = 0; h < hops; h++) {
    const next = new Set<string>();
    for (const id of frontier) {
      for (const n of neighborsForNode(db, id)) {
        if (!all.has(n)) {
          all.add(n);
          next.add(n);
        }
      }
    }
    frontier = next;
    if (frontier.size === 0) break;
  }
  if (nodeMeta(centerId)) all.add(centerId);
  const links = buildEdgesForNodeSet(db, all);
  const degree = new Map<string, number>();
  for (const l of links) {
    degree.set(l.source, (degree.get(l.source) || 0) + 1);
    degree.set(l.target, (degree.get(l.target) || 0) + 1);
  }
  const nodes: GraphNode[] = [];
  for (const id of all) {
    const m = nodeMeta(id);
    if (!m) continue;
    const d = degree.get(id) || 1;
    nodes.push({
      id,
      type: m.type,
      label: m.label,
      color: m.color,
      val: Math.min(8, 1 + Math.log2(d + 1)),
    });
  }
  return { nodes, links };
}

export function buildSampledGraph(db: Database.Database): GraphData {
  const topSoRows = db
    .prepare(
      `SELECT SalesOrder FROM sales_order_headers ORDER BY COALESCE(NetAmount, 0) DESC LIMIT ?`
    )
    .all(TOP_SO) as { SalesOrder: string }[];

  if (topSoRows.length === 0) {
    return { nodes: [], links: [] };
  }

  const soSet = new Set(topSoRows.map((r) => r.SalesOrder));
  const phSo = Array.from(soSet)
    .map(() => "?")
    .join(",");

  const bdSet = new Set<string>();
  const odSet = new Set<string>();
  const custSet = new Set<string>();
  const prodSet = new Set<string>();
  const plantSet = new Set<string>();
  const jeSet = new Set<string>();
  const paySet = new Set<string>();

  const bi = db
    .prepare(
      `SELECT DISTINCT BillingDocument, SalesOrder, Material FROM billing_document_items WHERE SalesOrder IN (${phSo})`
    )
    .all(...Array.from(soSet)) as { BillingDocument: string; SalesOrder: string; Material: string }[];
  for (const r of bi) {
    bdSet.add(r.BillingDocument);
    if (r.Material) prodSet.add(r.Material);
  }

  const oi = db
    .prepare(
      `SELECT DISTINCT OutboundDelivery, SalesOrder, Material, Plant FROM outbound_delivery_items WHERE SalesOrder IN (${phSo})`
    )
    .all(...Array.from(soSet)) as {
      OutboundDelivery: string;
      SalesOrder: string;
      Material: string;
      Plant: string;
    }[];
  for (const r of oi) {
    odSet.add(r.OutboundDelivery);
    if (r.Material) prodSet.add(r.Material);
    if (r.Plant) plantSet.add(r.Plant);
  }

  const headers = db
    .prepare(`SELECT SalesOrder, SoldToParty FROM sales_order_headers WHERE SalesOrder IN (${phSo})`)
    .all(...Array.from(soSet)) as { SalesOrder: string; SoldToParty: string }[];
  for (const h of headers) {
    if (h.SoldToParty) custSet.add(h.SoldToParty);
  }

  const si = db
    .prepare(
      `SELECT DISTINCT Material FROM sales_order_items WHERE SalesOrder IN (${phSo}) AND Material IS NOT NULL`
    )
    .all(...Array.from(soSet)) as { Material: string }[];
  for (const r of si) prodSet.add(r.Material);

  const bdArr = Array.from(bdSet);
  if (bdArr.length) {
    const phBd = bdArr.map(() => "?").join(",");
    const jrows = db
      .prepare(
        `SELECT DISTINCT AccountingDocument, FiscalYear, ReferenceDocument FROM journal_entry_items_ar WHERE ReferenceDocument IN (${phBd})`
      )
      .all(...bdArr) as {
        AccountingDocument: string;
        FiscalYear: string;
        ReferenceDocument: string;
      }[];
    for (const j of jrows) {
      jeSet.add(`${j.AccountingDocument}|${j.FiscalYear}`);
    }
    const acctFy = Array.from(jeSet).map((k) => {
      const [a, f] = k.split("|");
      return { AccountingDocument: a, FiscalYear: f };
    });
    if (acctFy.length) {
      const cond = acctFy.map(() => "(AccountingDocument = ? AND FiscalYear = ?)").join(" OR ");
      const flat = acctFy.flatMap((x) => [x.AccountingDocument, x.FiscalYear]);
      const prows = db
        .prepare(
          `SELECT DISTINCT AccountingDocument, FiscalYear FROM payments_accounts_receivable WHERE ${cond}`
        )
        .all(...flat) as { AccountingDocument: string; FiscalYear: string }[];
      for (const p of prows) paySet.add(`${p.AccountingDocument}|${p.FiscalYear}`);
    }
  }

  const nodeIds = new Set<string>();
  for (const so of soSet) nodeIds.add(idSalesOrder(so));
  for (const bd of bdSet) nodeIds.add(idBilling(bd));
  for (const od of odSet) nodeIds.add(idOutbound(od));
  for (const c of custSet) nodeIds.add(idCustomer(c));
  for (const p of prodSet) nodeIds.add(idProduct(p));
  for (const pl of plantSet) nodeIds.add(idPlant(pl));
  for (const k of jeSet) {
    const [ad, fy] = k.split("|");
    nodeIds.add(idJournal(ad, fy));
  }
  for (const k of paySet) {
    const [ad, fy] = k.split("|");
    nodeIds.add(idPayment(ad, fy));
  }

  const trimIfNeeded = (): Set<string> => {
    if (nodeIds.size <= MAX_NODES) return nodeIds;
    const scored = Array.from(nodeIds).map((id) => {
      const t = parseNodeId(id)?.type || "Product";
      let priority = 5;
      if (t === "SalesOrder") priority = 0;
      else if (t === "BillingDocument") priority = 1;
      else if (t === "OutboundDelivery") priority = 2;
      else if (t === "JournalEntry" || t === "Payment") priority = 3;
      else if (t === "Customer") priority = 4;
      else if (t === "Product") priority = 6;
      else priority = 7;
      return { id, priority };
    });
    scored.sort((a, b) => a.priority - b.priority || a.id.localeCompare(b.id));
    const keep = new Set(scored.slice(0, MAX_NODES).map((x) => x.id));
    for (const so of soSet) keep.add(idSalesOrder(so));
    if (keep.size > MAX_NODES) {
      const final = new Set<string>();
      let i = 0;
      for (const so of soSet) {
        final.add(idSalesOrder(so));
        i++;
      }
      for (const x of scored) {
        if (final.size >= MAX_NODES) break;
        final.add(x.id);
      }
      return final;
    }
    return keep;
  };

  const trimmed = trimIfNeeded();
  const links = buildEdgesForNodeSet(db, trimmed);
  const degree = new Map<string, number>();
  for (const l of links) {
    degree.set(l.source, (degree.get(l.source) || 0) + 1);
    degree.set(l.target, (degree.get(l.target) || 0) + 1);
  }

  const nodes: GraphNode[] = [];
  for (const id of trimmed) {
    const m = nodeMeta(id);
    if (!m) continue;
    const d = degree.get(id) || 1;
    nodes.push({
      id,
      type: m.type,
      label: m.type === "Product" ? id.slice(5, 18) : m.label,
      color: m.color,
      val: Math.min(8, 1 + Math.log2(d + 1)),
    });
  }

  return { nodes, links: links.filter((l) => trimmed.has(l.source) && trimmed.has(l.target)) };
}

export function getGraphData(focus?: string | null): GraphData {
  const db = getDb();
  if (focus) {
    const parsed = parseNodeId(focus);
    if (!parsed) return { nodes: [], links: [] };
    return buildSubgraphAround(db, focus, 2);
  }
  return buildSampledGraph(db);
}

export function isDatabaseEmpty(): boolean {
  try {
    const db = getDb();
    const row = db
      .prepare(`SELECT COUNT(*) as c FROM sales_order_headers`)
      .get() as { c: number };
    return row.c === 0;
  } catch {
    return true;
  }
}
