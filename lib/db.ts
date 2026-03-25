import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS sales_order_headers (
  SalesOrder TEXT PRIMARY KEY,
  SalesOrderType TEXT,
  SalesOrganization TEXT,
  CreationDate TEXT,
  CustomerPurchaseOrderNumber TEXT,
  SoldToParty TEXT,
  ShipToParty TEXT,
  NetAmount REAL,
  TransactionCurrency TEXT,
  OverallSDProcessStatus TEXT,
  OverallTotalDeliveryStatus TEXT,
  OverallBillingStatus TEXT
);

CREATE TABLE IF NOT EXISTS sales_order_items (
  SalesOrder TEXT,
  SalesOrderItem TEXT,
  Material TEXT,
  SalesOrderItemText TEXT,
  RequestedQuantity REAL,
  NetAmount REAL,
  Plant TEXT,
  StorageLocation TEXT,
  PRIMARY KEY (SalesOrder, SalesOrderItem)
);

CREATE TABLE IF NOT EXISTS billing_document_headers (
  BillingDocument TEXT PRIMARY KEY,
  BillingDocumentType TEXT,
  BillingDocumentDate TEXT,
  SalesOrganization TEXT,
  SoldToParty TEXT,
  PayerParty TEXT,
  TotalNetAmount REAL,
  TransactionCurrency TEXT,
  OverallBillingStatus TEXT,
  CreationDate TEXT
);

CREATE TABLE IF NOT EXISTS billing_document_items (
  BillingDocument TEXT,
  BillingDocumentItem TEXT,
  SalesOrder TEXT,
  SalesOrderItem TEXT,
  Material TEXT,
  BillingQuantity REAL,
  NetAmount REAL,
  Plant TEXT,
  PRIMARY KEY (BillingDocument, BillingDocumentItem)
);

CREATE TABLE IF NOT EXISTS billing_document_cancellations (
  BillingDocument TEXT PRIMARY KEY,
  CancellationDocument TEXT,
  CancellationDate TEXT,
  ReasonForCancellation TEXT
);

CREATE TABLE IF NOT EXISTS outbound_delivery_headers (
  OutboundDelivery TEXT PRIMARY KEY,
  ShipToParty TEXT,
  ShippingPoint TEXT,
  ActualGoodsMovementDate TEXT,
  PlannedGoodsIssueDate TEXT,
  OverallDeliveryStatus TEXT,
  OverallPickingStatus TEXT,
  OverallPackingStatus TEXT,
  TotalGrossWeight REAL,
  TotalNetWeight REAL
);

CREATE TABLE IF NOT EXISTS outbound_delivery_items (
  OutboundDelivery TEXT,
  OutboundDeliveryItem TEXT,
  SalesOrder TEXT,
  SalesOrderItem TEXT,
  Material TEXT,
  ActualDeliveryQuantity REAL,
  Plant TEXT,
  StorageLocation TEXT,
  PRIMARY KEY (OutboundDelivery, OutboundDeliveryItem)
);

CREATE TABLE IF NOT EXISTS journal_entry_items_ar (
  AccountingDocument TEXT,
  AccountingDocumentItem TEXT,
  CompanyCode TEXT,
  FiscalYear TEXT,
  GLAccount TEXT,
  ReferenceDocument TEXT,
  AmountInTransactionCurrency REAL,
  TransactionCurrency TEXT,
  AmountInCompanyCodeCurrency REAL,
  CompanyCodeCurrency TEXT,
  PostingDate TEXT,
  DocumentDate TEXT,
  AccountingDocumentType TEXT,
  CostCenter TEXT,
  ProfitCenter TEXT,
  PRIMARY KEY (AccountingDocument, AccountingDocumentItem, FiscalYear)
);

CREATE TABLE IF NOT EXISTS payments_accounts_receivable (
  AccountingDocument TEXT,
  AccountingDocumentItem TEXT,
  CompanyCode TEXT,
  FiscalYear TEXT,
  PaymentReference TEXT,
  PaymentMethod TEXT,
  PaymentBlockingReason TEXT,
  AmountInTransactionCurrency REAL,
  TransactionCurrency TEXT,
  ClearingDocument TEXT,
  ClearingDate TEXT,
  PRIMARY KEY (AccountingDocument, AccountingDocumentItem, FiscalYear)
);

CREATE TABLE IF NOT EXISTS business_partners (
  BusinessPartner TEXT PRIMARY KEY,
  BusinessPartnerFullName TEXT,
  BusinessPartnerType TEXT,
  SearchTerm1 TEXT,
  Industry TEXT,
  Country TEXT,
  Region TEXT
);

CREATE TABLE IF NOT EXISTS business_partner_addresses (
  BusinessPartner TEXT,
  AddressID TEXT,
  StreetName TEXT,
  HouseNumber TEXT,
  CityName TEXT,
  PostalCode TEXT,
  Country TEXT,
  Region TEXT,
  PRIMARY KEY (BusinessPartner, AddressID)
);

CREATE TABLE IF NOT EXISTS products (
  Product TEXT PRIMARY KEY,
  ProductType TEXT,
  BaseUnit TEXT,
  ProductGroup TEXT,
  Division TEXT,
  GrossWeight REAL,
  NetWeight REAL,
  WeightUnit TEXT
);

CREATE TABLE IF NOT EXISTS product_descriptions (
  Product TEXT,
  Language TEXT,
  ProductDescription TEXT,
  PRIMARY KEY (Product, Language)
);

CREATE TABLE IF NOT EXISTS plants (
  Plant TEXT PRIMARY KEY,
  PlantName TEXT,
  CompanyCode TEXT,
  Country TEXT,
  Region TEXT,
  CityName TEXT,
  FactoryCalendar TEXT
);

CREATE TABLE IF NOT EXISTS product_plants (
  Product TEXT,
  Plant TEXT,
  PRIMARY KEY (Product, Plant)
);

CREATE TABLE IF NOT EXISTS product_storage_locations (
  Product TEXT,
  Plant TEXT,
  StorageLocation TEXT,
  PRIMARY KEY (Product, Plant, StorageLocation)
);

CREATE TABLE IF NOT EXISTS customer_company_assignments (
  Customer TEXT,
  CompanyCode TEXT,
  PaymentTerms TEXT,
  ReconciliationGLAccount TEXT,
  PRIMARY KEY (Customer, CompanyCode)
);

CREATE TABLE IF NOT EXISTS customer_sales_area_assignments (
  Customer TEXT,
  SalesOrganization TEXT,
  DistributionChannel TEXT,
  Division TEXT,
  CustomerPriceGroup TEXT,
  CustomerGroup TEXT,
  ShippingConditions TEXT,
  DeliveryPriority TEXT,
  PRIMARY KEY (Customer, SalesOrganization, DistributionChannel, Division)
);
`;

function getDbPath(): string {
  const defaultPath = path.join(process.cwd(), "data", "o2c.db");
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    return defaultPath;
  }
  if (url.startsWith("file:")) {
    const raw = url.replace(/^file:/, "");
    return path.isAbsolute(raw) ? raw : path.join(process.cwd(), raw);
  }
  return path.isAbsolute(url) ? url : path.join(process.cwd(), url);
}

let dbInstance: Database.Database | null = null;

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;
  const dbPath = getDbPath();
  const dir = path.dirname(dbPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  dbInstance = new Database(dbPath);
  dbInstance.pragma("journal_mode = WAL");
  dbInstance.exec(SCHEMA_SQL);
  return dbInstance;
}

export function resetDbSingleton(): void {
  if (dbInstance) {
    try {
      dbInstance.close();
    } catch {
      /* ignore */
    }
    dbInstance = null;
  }
}
