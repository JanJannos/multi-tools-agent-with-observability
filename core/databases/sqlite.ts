import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const MIN_CATALOG_ITEMS = 1000;

let db: Database.Database | null = null;

export const getSqliteDb = (filePath: string): Database.Database => {
  if (!db) {
    mkdirSync(dirname(filePath), { recursive: true });
    db = new Database(filePath);
    db.pragma("journal_mode = WAL");
  }
  return db;
};

const CATEGORIES = [
  "electronics",
  "furniture",
  "stationery",
  "clothing",
  "sports",
  "home",
  "garden",
  "toys",
  "books",
  "food",
] as const;

const PRODUCT_PREFIXES = [
  "Pro",
  "Ultra",
  "Eco",
  "Smart",
  "Classic",
  "Premium",
  "Compact",
  "Deluxe",
  "Basic",
  "Max",
];

const PRODUCT_TYPES = [
  "Mouse",
  "Keyboard",
  "Hub",
  "Desk",
  "Chair",
  "Notebook",
  "Lamp",
  "Shelf",
  "Bottle",
  "Bag",
  "Cable",
  "Monitor",
  "Speaker",
  "Headset",
  "Stand",
  "Rug",
  "Planter",
  "Toolkit",
  "Ball",
  "Puzzle",
  "Novel",
  "Cookbook",
  "Snack",
  "Tea",
];

const ORDER_STATUSES = ["pending", "shipped", "delivered", "cancelled"] as const;

const buildCatalogRows = (count: number) => {
  const products: Array<[number, string, string, number, number]> = [];
  for (let id = 1; id <= count; id++) {
    const category = CATEGORIES[id % CATEGORIES.length];
    const prefix = PRODUCT_PREFIXES[id % PRODUCT_PREFIXES.length];
    const type = PRODUCT_TYPES[(id * 3) % PRODUCT_TYPES.length];
    const name = `${prefix} ${type} ${id}`;
    const price = Number((5 + (id % 500) * 0.37 + (id % 7) * 2.5).toFixed(2));
    const stock = 10 + (id * 17) % 250;
    products.push([id, name, category, price, stock]);
  }
  return products;
};

const buildOrderRows = (productCount: number, orderCount: number) => {
  const orders: Array<[number, number, number, string, string]> = [];
  for (let id = 1; id <= orderCount; id++) {
    const productId = 1 + (id * 13) % productCount;
    const quantity = 1 + (id % 12);
    const status = ORDER_STATUSES[id % ORDER_STATUSES.length];
    const day = String(1 + (id % 28)).padStart(2, "0");
    const month = String(1 + (id % 12)).padStart(2, "0");
    orders.push([id, productId, quantity, status, `2025-${month}-${day}`]);
  }
  return orders;
};

export const seedSqliteCatalog = (filePath: string): void => {
  const database = getSqliteDb(filePath);
  database.exec(`
    CREATE TABLE IF NOT EXISTS product_catalog_items (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category TEXT NOT NULL,
      price REAL NOT NULL,
      stock INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS product_order_records (
      id INTEGER PRIMARY KEY,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      status TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
  `);

  const count = database.prepare("SELECT COUNT(*) as c FROM product_catalog_items").get() as { c: number };
  if (count.c >= MIN_CATALOG_ITEMS) return;

  if (count.c > 0) {
    database.exec("DELETE FROM product_order_records; DELETE FROM product_catalog_items;");
  }

  const products = buildCatalogRows(MIN_CATALOG_ITEMS);
  const orders = buildOrderRows(MIN_CATALOG_ITEMS, 800);

  const insertProduct = database.prepare(
    "INSERT INTO product_catalog_items (id, name, category, price, stock) VALUES (?, ?, ?, ?, ?)",
  );
  const insertOrder = database.prepare(
    "INSERT INTO product_order_records (id, product_id, quantity, status, created_at) VALUES (?, ?, ?, ?, ?)",
  );

  const tx = database.transaction(() => {
    products.forEach((p) => insertProduct.run(...p));
    orders.forEach((o) => insertOrder.run(...o));
  });
  tx();
};
