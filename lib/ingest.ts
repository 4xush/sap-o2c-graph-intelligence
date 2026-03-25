import fs from "fs";
import path from "path";
import type Database from "better-sqlite3";
import Papa from "papaparse";

/** Folder name (under data/) → SQLite table name */
export const FOLDER_TO_TABLE: Record<string, string> = {
  sales_order_headers: "sales_order_headers",
  sales_order_items: "sales_order_items",
  billing_document_headers: "billing_document_headers",
  billing_document_items: "billing_document_items",
  billing_document_cancellations: "billing_document_cancellations",
  outbound_delivery_headers: "outbound_delivery_headers",
  outbound_delivery_items: "outbound_delivery_items",
  journal_entry_items_accounts_receivable: "journal_entry_items_ar",
  payments_accounts_receivable: "payments_accounts_receivable",
  business_partners: "business_partners",
  business_partner_addresses: "business_partner_addresses",
  products: "products",
  product_descriptions: "product_descriptions",
  plants: "plants",
  product_plants: "product_plants",
  product_storage_locations: "product_storage_locations",
  customer_company_assignments: "customer_company_assignments",
  customer_sales_area_assignments: "customer_sales_area_assignments",
};

const TABLE_COLUMNS: Record<string, string[]> = {
  sales_order_headers: [
    "SalesOrder",
    "SalesOrderType",
    "SalesOrganization",
    "CreationDate",
    "CustomerPurchaseOrderNumber",
    "SoldToParty",
    "ShipToParty",
    "NetAmount",
    "TransactionCurrency",
    "OverallSDProcessStatus",
    "OverallTotalDeliveryStatus",
    "OverallBillingStatus",
  ],
  sales_order_items: [
    "SalesOrder",
    "SalesOrderItem",
    "Material",
    "SalesOrderItemText",
    "RequestedQuantity",
    "NetAmount",
    "Plant",
    "StorageLocation",
  ],
  billing_document_headers: [
    "BillingDocument",
    "BillingDocumentType",
    "BillingDocumentDate",
    "SalesOrganization",
    "SoldToParty",
    "PayerParty",
    "TotalNetAmount",
    "TransactionCurrency",
    "OverallBillingStatus",
    "CreationDate",
  ],
  billing_document_items: [
    "BillingDocument",
    "BillingDocumentItem",
    "SalesOrder",
    "SalesOrderItem",
    "Material",
    "BillingQuantity",
    "NetAmount",
    "Plant",
  ],
  billing_document_cancellations: [
    "BillingDocument",
    "CancellationDocument",
    "CancellationDate",
    "ReasonForCancellation",
  ],
  outbound_delivery_headers: [
    "OutboundDelivery",
    "ShipToParty",
    "ShippingPoint",
    "ActualGoodsMovementDate",
    "PlannedGoodsIssueDate",
    "OverallDeliveryStatus",
    "OverallPickingStatus",
    "OverallPackingStatus",
    "TotalGrossWeight",
    "TotalNetWeight",
  ],
  outbound_delivery_items: [
    "OutboundDelivery",
    "OutboundDeliveryItem",
    "SalesOrder",
    "SalesOrderItem",
    "Material",
    "ActualDeliveryQuantity",
    "Plant",
    "StorageLocation",
  ],
  journal_entry_items_ar: [
    "AccountingDocument",
    "AccountingDocumentItem",
    "CompanyCode",
    "FiscalYear",
    "GLAccount",
    "ReferenceDocument",
    "AmountInTransactionCurrency",
    "TransactionCurrency",
    "AmountInCompanyCodeCurrency",
    "CompanyCodeCurrency",
    "PostingDate",
    "DocumentDate",
    "AccountingDocumentType",
    "CostCenter",
    "ProfitCenter",
  ],
  payments_accounts_receivable: [
    "AccountingDocument",
    "AccountingDocumentItem",
    "CompanyCode",
    "FiscalYear",
    "PaymentReference",
    "PaymentMethod",
    "PaymentBlockingReason",
    "AmountInTransactionCurrency",
    "TransactionCurrency",
    "ClearingDocument",
    "ClearingDate",
  ],
  business_partners: [
    "BusinessPartner",
    "BusinessPartnerFullName",
    "BusinessPartnerType",
    "SearchTerm1",
    "Industry",
    "Country",
    "Region",
  ],
  business_partner_addresses: [
    "BusinessPartner",
    "AddressID",
    "StreetName",
    "HouseNumber",
    "CityName",
    "PostalCode",
    "Country",
    "Region",
  ],
  products: [
    "Product",
    "ProductType",
    "BaseUnit",
    "ProductGroup",
    "Division",
    "GrossWeight",
    "NetWeight",
    "WeightUnit",
  ],
  product_descriptions: ["Product", "Language", "ProductDescription"],
  plants: [
    "Plant",
    "PlantName",
    "CompanyCode",
    "Country",
    "Region",
    "CityName",
    "FactoryCalendar",
  ],
  product_plants: ["Product", "Plant"],
  product_storage_locations: ["Product", "Plant", "StorageLocation"],
  customer_company_assignments: [
    "Customer",
    "CompanyCode",
    "PaymentTerms",
    "ReconciliationGLAccount",
  ],
  customer_sales_area_assignments: [
    "Customer",
    "SalesOrganization",
    "DistributionChannel",
    "Division",
    "CustomerPriceGroup",
    "CustomerGroup",
    "ShippingConditions",
    "DeliveryPriority",
  ],
};

function str(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "object") return JSON.stringify(v);
  const s = String(v).trim();
  return s === "" ? null : s;
}

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = parseFloat(String(v));
  return Number.isFinite(n) ? n : null;
}

function normalizeItemId(v: unknown): string | null {
  const s = str(v);
  if (!s) return null;
  const stripped = s.replace(/^0+/, "") || "0";
  return stripped;
}

/** Map JSON / loose keys → canonical row for a table */
export function mapRowToTable(table: string, raw: Record<string, unknown>): Record<string, unknown> {
  const r = raw;
  const g = (keys: string[]) => {
    for (const k of keys) {
      if (r[k] !== undefined && r[k] !== null && r[k] !== "") return r[k];
    }
    return undefined;
  };

  switch (table) {
    case "sales_order_headers":
      return {
        SalesOrder: str(g(["SalesOrder", "salesOrder"])),
        SalesOrderType: str(g(["SalesOrderType", "salesOrderType"])),
        SalesOrganization: str(g(["SalesOrganization", "salesOrganization"])),
        CreationDate: str(g(["CreationDate", "creationDate"])),
        CustomerPurchaseOrderNumber: str(
          g(["CustomerPurchaseOrderNumber", "customerPurchaseOrderNumber", "purchaseOrderByCustomer"])
        ),
        SoldToParty: str(g(["SoldToParty", "soldToParty"])),
        ShipToParty: str(g(["ShipToParty", "shipToParty", "SoldToParty", "soldToParty"])),
        NetAmount: num(g(["NetAmount", "totalNetAmount", "netAmount"])),
        TransactionCurrency: str(g(["TransactionCurrency", "transactionCurrency"])),
        OverallSDProcessStatus: str(g(["OverallSDProcessStatus", "overallSdProcessStatus"])) ?? "",
        OverallTotalDeliveryStatus: str(
          g(["OverallTotalDeliveryStatus", "overallDeliveryStatus", "overallTotalDeliveryStatus"])
        ),
        OverallBillingStatus: str(
          g([
            "OverallBillingStatus",
            "overallBillingStatus",
            "overallOrdReltdBillgStatus",
            "headerBillingBlockReason",
          ])
        ),
      };
    case "sales_order_items":
      return {
        SalesOrder: str(g(["SalesOrder", "salesOrder"])),
        SalesOrderItem:
          str(g(["SalesOrderItem", "salesOrderItem"])) ?? normalizeItemId(g(["salesOrderItem"])) ?? "",
        Material: str(g(["Material", "material"])),
        SalesOrderItemText: str(g(["SalesOrderItemText", "salesOrderItemText"])) ?? "",
        RequestedQuantity: num(g(["RequestedQuantity", "requestedQuantity"])),
        NetAmount: num(g(["NetAmount", "netAmount"])),
        Plant: str(g(["Plant", "plant", "productionPlant", "supplyingPlant"])),
        StorageLocation: str(g(["StorageLocation", "storageLocation"])) ?? "",
      };
    case "billing_document_headers":
      return {
        BillingDocument: str(g(["BillingDocument", "billingDocument"])),
        BillingDocumentType: str(g(["BillingDocumentType", "billingDocumentType"])),
        BillingDocumentDate: str(g(["BillingDocumentDate", "billingDocumentDate"])),
        SalesOrganization: str(g(["SalesOrganization", "salesOrganization", "companyCode"])) ?? "",
        SoldToParty: str(g(["SoldToParty", "soldToParty"])),
        PayerParty: str(g(["PayerParty", "payerParty"])) ?? "",
        TotalNetAmount: num(g(["TotalNetAmount", "totalNetAmount"])),
        TransactionCurrency: str(g(["TransactionCurrency", "transactionCurrency"])),
        OverallBillingStatus: str(g(["OverallBillingStatus", "overallBillingStatus"])) ?? "",
        CreationDate: str(g(["CreationDate", "creationDate"])),
      };
    case "billing_document_items":
      return {
        BillingDocument: str(g(["BillingDocument", "billingDocument"])),
        BillingDocumentItem: str(g(["BillingDocumentItem", "billingDocumentItem"])),
        SalesOrder: str(g(["SalesOrder", "salesOrder", "referenceSdDocument"])),
        SalesOrderItem: str(
          g(["SalesOrderItem", "salesOrderItem", "referenceSdDocumentItem"])
        ),
        Material: str(g(["Material", "material"])),
        BillingQuantity: num(g(["BillingQuantity", "billingQuantity"])),
        NetAmount: num(g(["NetAmount", "netAmount"])),
        Plant: str(g(["Plant", "plant"])) ?? "",
      };
    case "billing_document_cancellations":
      return {
        BillingDocument: str(g(["BillingDocument", "billingDocument"])),
        CancellationDocument: str(
          g(["CancellationDocument", "cancellationDocument", "cancelledBillingDocument", "accountingDocument"])
        ),
        CancellationDate: str(
          g(["CancellationDate", "cancellationDate", "lastChangeDateTime", "billingDocumentDate"])
        ),
        ReasonForCancellation: str(
          g(["ReasonForCancellation", "reasonForCancellation", "billingDocumentType"])
        ),
      };
    case "outbound_delivery_headers":
      return {
        OutboundDelivery: str(g(["OutboundDelivery", "outboundDelivery", "deliveryDocument"])),
        ShipToParty: str(g(["ShipToParty", "shipToParty"])) ?? "",
        ShippingPoint: str(g(["ShippingPoint", "shippingPoint"])) ?? "",
        ActualGoodsMovementDate: str(g(["ActualGoodsMovementDate", "actualGoodsMovementDate"])),
        PlannedGoodsIssueDate: str(g(["PlannedGoodsIssueDate", "plannedGoodsIssueDate", "creationDate"])),
        OverallDeliveryStatus: str(
          g(["OverallDeliveryStatus", "overallDeliveryStatus", "overallGoodsMovementStatus", "hdrGeneralIncompletionStatus"])
        ),
        OverallPickingStatus: str(g(["OverallPickingStatus", "overallPickingStatus"])) ?? "",
        OverallPackingStatus: str(g(["OverallPackingStatus", "overallPackingStatus"])) ?? "",
        TotalGrossWeight: num(g(["TotalGrossWeight", "totalGrossWeight"])),
        TotalNetWeight: num(g(["TotalNetWeight", "totalNetWeight"])),
      };
    case "outbound_delivery_items":
      return {
        OutboundDelivery: str(g(["OutboundDelivery", "outboundDelivery", "deliveryDocument"])),
        OutboundDeliveryItem: str(g(["OutboundDeliveryItem", "outboundDeliveryItem", "deliveryDocumentItem"])),
        SalesOrder: str(g(["SalesOrder", "salesOrder", "referenceSdDocument"])),
        SalesOrderItem: str(g(["SalesOrderItem", "salesOrderItem", "referenceSdDocumentItem"])),
        Material: str(g(["Material", "material"])) ?? "",
        ActualDeliveryQuantity: num(g(["ActualDeliveryQuantity", "actualDeliveryQuantity"])),
        Plant: str(g(["Plant", "plant"])),
        StorageLocation: str(g(["StorageLocation", "storageLocation"])) ?? "",
      };
    case "journal_entry_items_ar":
      return {
        AccountingDocument: str(g(["AccountingDocument", "accountingDocument"])),
        AccountingDocumentItem: str(g(["AccountingDocumentItem", "accountingDocumentItem"])),
        CompanyCode: str(g(["CompanyCode", "companyCode"])),
        FiscalYear: str(g(["FiscalYear", "fiscalYear"])),
        GLAccount: str(g(["GLAccount", "glAccount"])),
        ReferenceDocument: str(g(["ReferenceDocument", "referenceDocument"])),
        AmountInTransactionCurrency: num(g(["AmountInTransactionCurrency", "amountInTransactionCurrency"])),
        TransactionCurrency: str(g(["TransactionCurrency", "transactionCurrency"])),
        AmountInCompanyCodeCurrency: num(g(["AmountInCompanyCodeCurrency", "amountInCompanyCodeCurrency"])),
        CompanyCodeCurrency: str(g(["CompanyCodeCurrency", "companyCodeCurrency"])),
        PostingDate: str(g(["PostingDate", "postingDate"])),
        DocumentDate: str(g(["DocumentDate", "documentDate"])),
        AccountingDocumentType: str(g(["AccountingDocumentType", "accountingDocumentType"])),
        CostCenter: str(g(["CostCenter", "costCenter"])) ?? "",
        ProfitCenter: str(g(["ProfitCenter", "profitCenter"])) ?? "",
      };
    case "payments_accounts_receivable":
      return {
        AccountingDocument: str(g(["AccountingDocument", "accountingDocument"])),
        AccountingDocumentItem: str(g(["AccountingDocumentItem", "accountingDocumentItem"])),
        CompanyCode: str(g(["CompanyCode", "companyCode"])),
        FiscalYear: str(g(["FiscalYear", "fiscalYear"])),
        PaymentReference: str(
          g(["PaymentReference", "paymentReference", "assignmentReference", "invoiceReference"])
        ),
        PaymentMethod: str(g(["PaymentMethod", "paymentMethod"])) ?? "",
        PaymentBlockingReason: str(g(["PaymentBlockingReason", "paymentBlockingReason"])) ?? "",
        AmountInTransactionCurrency: num(g(["AmountInTransactionCurrency", "amountInTransactionCurrency"])),
        TransactionCurrency: str(g(["TransactionCurrency", "transactionCurrency"])),
        ClearingDocument: str(g(["ClearingDocument", "clearingAccountingDocument", "clearingDocument"])),
        ClearingDate: str(g(["ClearingDate", "clearingDate"])),
      };
    case "business_partners":
      return {
        BusinessPartner: str(g(["BusinessPartner", "businessPartner", "customer"])),
        BusinessPartnerFullName: str(
          g(["BusinessPartnerFullName", "businessPartnerFullName", "organizationBpName1", "businessPartnerName"])
        ),
        BusinessPartnerType: str(g(["BusinessPartnerType", "businessPartnerType", "businessPartnerCategory"])) ?? "",
        SearchTerm1: str(g(["SearchTerm1", "searchTerm1", "organizationBpName1"])) ?? "",
        Industry: str(g(["Industry", "industry"])) ?? "",
        Country: str(g(["Country", "country"])) ?? "",
        Region: str(g(["Region", "region"])) ?? "",
      };
    case "business_partner_addresses":
      return {
        BusinessPartner: str(g(["BusinessPartner", "businessPartner"])),
        AddressID: str(g(["AddressID", "addressId"])),
        StreetName: str(g(["StreetName", "streetName"])) ?? "",
        HouseNumber: str(g(["HouseNumber", "houseNumber"])) ?? "",
        CityName: str(g(["CityName", "cityName"])) ?? "",
        PostalCode: str(g(["PostalCode", "postalCode"])) ?? "",
        Country: str(g(["Country", "country"])) ?? "",
        Region: str(g(["Region", "region"])) ?? "",
      };
    case "products":
      return {
        Product: str(g(["Product", "product"])),
        ProductType: str(g(["ProductType", "productType"])) ?? "",
        BaseUnit: str(g(["BaseUnit", "baseUnit"])) ?? "",
        ProductGroup: str(g(["ProductGroup", "productGroup"])) ?? "",
        Division: str(g(["Division", "division"])) ?? "",
        GrossWeight: num(g(["GrossWeight", "grossWeight"])),
        NetWeight: num(g(["NetWeight", "netWeight"])),
        WeightUnit: str(g(["WeightUnit", "weightUnit"])) ?? "",
      };
    case "product_descriptions":
      return {
        Product: str(g(["Product", "product"])),
        Language: str(g(["Language", "language"])),
        ProductDescription: str(g(["ProductDescription", "productDescription"])) ?? "",
      };
    case "plants":
      return {
        Plant: str(g(["Plant", "plant"])),
        PlantName: str(g(["PlantName", "plantName"])) ?? "",
        CompanyCode: str(g(["CompanyCode", "companyCode", "valuationArea"])) ?? "",
        Country: str(g(["Country", "country"])) ?? "",
        Region: str(g(["Region", "region"])) ?? "",
        CityName: str(g(["CityName", "cityName"])) ?? "",
        FactoryCalendar: str(g(["FactoryCalendar", "factoryCalendar"])) ?? "",
      };
    case "product_plants":
      return {
        Product: str(g(["Product", "product"])),
        Plant: str(g(["Plant", "plant"])),
      };
    case "product_storage_locations":
      return {
        Product: str(g(["Product", "product"])),
        Plant: str(g(["Plant", "plant"])),
        StorageLocation: str(g(["StorageLocation", "storageLocation"])),
      };
    case "customer_company_assignments":
      return {
        Customer: str(g(["Customer", "customer"])),
        CompanyCode: str(g(["CompanyCode", "companyCode"])),
        PaymentTerms: str(g(["PaymentTerms", "paymentTerms"])) ?? "",
        ReconciliationGLAccount: str(
          g(["ReconciliationGLAccount", "reconciliationGLAccount", "reconciliationAccount"])
        ),
      };
    case "customer_sales_area_assignments":
      return {
        Customer: str(g(["Customer", "customer"])),
        SalesOrganization: str(g(["SalesOrganization", "salesOrganization"])),
        DistributionChannel: str(g(["DistributionChannel", "distributionChannel"])),
        Division: str(g(["Division", "division"])),
        CustomerPriceGroup: str(g(["CustomerPriceGroup", "customerPriceGroup"])) ?? "",
        CustomerGroup: str(g(["CustomerGroup", "customerGroup"])) ?? "",
        ShippingConditions: str(g(["ShippingConditions", "shippingCondition", "shippingConditions"])) ?? "",
        DeliveryPriority: str(g(["DeliveryPriority", "deliveryPriority"])) ?? "",
      };
    default:
      return raw;
  }
}

function rowHasPrimaryFields(table: string, row: Record<string, unknown>): boolean {
  switch (table) {
    case "sales_order_headers":
      return Boolean(row.SalesOrder);
    case "sales_order_items":
      return Boolean(row.SalesOrder && row.SalesOrderItem);
    case "billing_document_headers":
    case "billing_document_cancellations":
      return Boolean(row.BillingDocument);
    case "billing_document_items":
      return Boolean(row.BillingDocument && row.BillingDocumentItem);
    case "outbound_delivery_headers":
      return Boolean(row.OutboundDelivery);
    case "outbound_delivery_items":
      return Boolean(row.OutboundDelivery && row.OutboundDeliveryItem);
    case "journal_entry_items_ar":
    case "payments_accounts_receivable":
      return Boolean(row.AccountingDocument && row.AccountingDocumentItem && row.FiscalYear);
    case "business_partners":
      return Boolean(row.BusinessPartner);
    case "business_partner_addresses":
      return Boolean(row.BusinessPartner && row.AddressID);
    case "products":
      return Boolean(row.Product);
    case "product_descriptions":
      return Boolean(row.Product && row.Language);
    case "plants":
      return Boolean(row.Plant);
    case "product_plants":
      return Boolean(row.Product && row.Plant);
    case "product_storage_locations":
      return Boolean(row.Product && row.Plant && row.StorageLocation);
    case "customer_company_assignments":
      return Boolean(row.Customer && row.CompanyCode);
    case "customer_sales_area_assignments":
      return Boolean(row.Customer && row.SalesOrganization && row.DistributionChannel && row.Division);
    default:
      return true;
  }
}

export function ingestTable(
  db: Database.Database,
  table: string,
  rows: Record<string, unknown>[]
): number {
  const columns = TABLE_COLUMNS[table];
  if (!columns || rows.length === 0) return 0;

  const mapped = rows
    .map((raw) => mapRowToTable(table, raw))
    .filter((row) => rowHasPrimaryFields(table, row));

  if (mapped.length === 0) return 0;

  const placeholders = columns.map(() => "?").join(", ");
  const sql = `INSERT OR REPLACE INTO ${table} (${columns.join(", ")}) VALUES (${placeholders})`;
  const stmt = db.prepare(sql);
  const insertMany = db.transaction((batch: Record<string, unknown>[]) => {
    for (const row of batch) {
      const vals = columns.map((c) => row[c] ?? null);
      stmt.run(...vals);
    }
  });
  insertMany(mapped);
  return mapped.length;
}

function readJsonlLines(filePath: string): Record<string, unknown>[] {
  const text = fs.readFileSync(filePath, "utf8");
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  const out: Record<string, unknown>[] = [];
  for (const line of lines) {
    try {
      out.push(JSON.parse(line) as Record<string, unknown>);
    } catch {
      /* skip bad line */
    }
  }
  return out;
}

function readCsvFile(filePath: string): Record<string, unknown>[] {
  const text = fs.readFileSync(filePath, "utf8");
  const parsed = Papa.parse<Record<string, unknown>>(text, {
    header: true,
    skipEmptyLines: true,
    dynamicTyping: false,
  });
  return parsed.data.filter((r) => Object.keys(r).length > 0);
}

export function readDataFilesFromFolder(folderPath: string): Record<string, unknown>[] {
  if (!fs.existsSync(folderPath)) return [];
  const names = fs.readdirSync(folderPath);
  const all: Record<string, unknown>[] = [];
  for (const name of names) {
    const fp = path.join(folderPath, name);
    if (!fs.statSync(fp).isFile()) continue;
    const lower = name.toLowerCase();
    if (lower.endsWith(".jsonl") || lower.endsWith(".ndjson")) {
      all.push(...readJsonlLines(fp));
    } else if (lower.endsWith(".csv")) {
      all.push(...readCsvFile(fp));
    } else if (lower.endsWith(".parquet")) {
      console.warn(`Skipping parquet (no parser): ${fp}`);
    }
  }
  return all;
}
