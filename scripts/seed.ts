import path from "path";
import fs from "fs";
import { getDb, resetDbSingleton } from "../lib/db";

function loadEnvLocal() {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  const text = fs.readFileSync(p, "utf8");
  for (const line of text.split("\n")) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i === -1) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    if (process.env[k] === undefined) process.env[k] = v;
  }
}
import {
  FOLDER_TO_TABLE,
  readDataFilesFromFolder,
  ingestTable,
} from "../lib/ingest";

const DATA_DIR = path.resolve(process.cwd(), "data");

function main() {
  loadEnvLocal();
  resetDbSingleton();
  const db = getDb();

  if (!fs.existsSync(DATA_DIR)) {
    console.error(`Data directory not found: ${DATA_DIR}`);
    process.exit(1);
  }

  const entries = fs.readdirSync(DATA_DIR, { withFileTypes: true });
  let totalRows = 0;

  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    const folderName = ent.name;
    const table = FOLDER_TO_TABLE[folderName];
    if (!table) {
      console.log(`Skipping unmapped folder: ${folderName}`);
      continue;
    }
    const folderPath = path.join(DATA_DIR, folderName);
    const rows = readDataFilesFromFolder(folderPath);
    if (rows.length === 0) {
      console.log(`No data files in ${folderName}, skipping`);
      continue;
    }
    const n = ingestTable(db, table, rows);
    totalRows += n;
    console.log(`Ingested ${n} rows into table ${table}`);
  }

  console.log(`Done. Total rows ingested: ${totalRows}`);
  db.close();
  resetDbSingleton();
}

main();
