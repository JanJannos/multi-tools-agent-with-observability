import { getSqliteDb } from "../databases/sqlite";
import { type ToolDefinition, readCacheTtl } from "./BaseTool";

const normalizeCategoryFilters = (query: string): string =>
  query.replace(/category\s*=\s*'([^']+)'/gi, (_, category) => {
    const escaped = String(category).replace(/'/g, "''");
    return `LOWER(category)=LOWER('${escaped}')`;
  });

// Map common wrong table names the LLM uses to actual table names
const TABLE_NAME_MAP: Record<string, string> = {
  order: "product_order_records",
  orders: "product_order_records",
  products: "product_catalog_items",
  catalog: "product_catalog_items",
  items: "product_catalog_items",
};

const SQL_RESERVED = new Set([
  "on", "where", "join", "inner", "left", "right", "outer", "cross", "natural", "full",
  "from", "select", "order", "group", "having", "limit", "offset", "union", "except",
  "intersect", "as", "by", "and", "or", "not", "null", "is", "in", "like", "between",
  "set", "into", "values", "distinct", "all", "any", "exists", "case", "when", "then", "else", "end",
]);

const normalizeTableNames = (query: string): string => {
  // First pass: fix wrong table names in FROM/JOIN clauses
  let normalized = query.replace(/\b(FROM|JOIN)\s+(\w+)\b/gi, (match, keyword: string, tableName: string) => {
    const mapped = TABLE_NAME_MAP[tableName.toLowerCase()];
    return mapped ? `${keyword} ${mapped}` : match;
  });

  // Build map: correct table name → alias (SQLite requires alias when one is defined)
  const tableToAlias: Record<string, string> = {};
  const aliasRe = /\b(?:FROM|JOIN)\s+(\w+)\s+(?:AS\s+)?([A-Za-z]\w*)\b/gi;
  let am;
  while ((am = aliasRe.exec(normalized)) !== null) {
    const [, tbl, alias] = am;
    if (!SQL_RESERVED.has(alias.toLowerCase()) && alias.toLowerCase() !== tbl.toLowerCase()) {
      tableToAlias[tbl.toLowerCase()] = alias;
    }
  }

  // Second pass: fix table-qualified column refs for wrong table names, using alias if one is defined
  for (const [wrong, correct] of Object.entries(TABLE_NAME_MAP)) {
    const replacement = tableToAlias[correct.toLowerCase()] ?? correct;
    normalized = normalized.replace(new RegExp(`\\b${wrong}\\.`, "gi"), `${replacement}.`);
  }

  // Third pass: if a correct table name has an alias defined, replace bare full-name refs with the alias
  // (SQLite requires alias when defined — e.g. must use p.name not product_catalog_items.name)
  for (const [tbl, alias] of Object.entries(tableToAlias)) {
    normalized = normalized.replace(new RegExp(`\\b${tbl}\\.`, "gi"), `${alias}.`);
  }

  return normalized;
};

const COL_TO_TABLE: Record<string, string> = {
  name: "product_catalog_items",
  category: "product_catalog_items",
  price: "product_catalog_items",
  stock: "product_catalog_items",
  product_id: "product_order_records",
  quantity: "product_order_records",
  status: "product_order_records",
  created_at: "product_order_records",
};

const repairAliasError = (sql: string, errorMsg: string): string | null => {
  // Handle "no such column: alias.col" — undefined alias or full table name when alias is defined
  const aliasMatch = errorMsg.match(/no such column: (\w+)\.(\w+)/);
  if (aliasMatch) {
    const [, alias, col] = aliasMatch;

    // Case: LLM used full table name (e.g. product_catalog_items.name) but an alias is defined
    // SQLite requires the alias — find it and replace
    const definedAliasMatch = sql.match(
      new RegExp(`\\b(?:FROM|JOIN)\\s+${alias}\\s+(?:AS\\s+)?(\\w+)\\b`, "i"),
    );
    if (definedAliasMatch) {
      const realAlias = definedAliasMatch[1];
      if (!SQL_RESERVED.has(realAlias.toLowerCase())) {
        return sql.replace(new RegExp(`\\b${alias}\\.`, "g"), `${realAlias}.`);
      }
    }

    const correctTable = COL_TO_TABLE[col];
    if (!correctTable) return null;

    const aliasSourceMatch = sql.match(
      new RegExp(`\\b(?:FROM|JOIN)\\s+(\\w+)\\s+(?:AS\\s+)?${alias}\\b`, "i"),
    );
    if (aliasSourceMatch) {
      const aliasedTable = aliasSourceMatch[1].toLowerCase();
      if (aliasedTable !== correctTable.toLowerCase()) {
        // alias is defined but points to the wrong table — swap to the correct table's alias
        const correctAliasMatch = sql.match(
          new RegExp(`\\b(?:FROM|JOIN)\\s+${correctTable}\\s+(?:AS\\s+)?(\\w+)\\b`, "i"),
        );
        const correctAlias = correctAliasMatch?.[1];
        if (correctAlias && !SQL_RESERVED.has(correctAlias.toLowerCase())) {
          return sql.replace(new RegExp(`\\b${alias}\\.${col}\\b`, "g"), `${correctAlias}.${col}`);
        }
      }
      return null;
    }

    return sql.replace(new RegExp(`\\b${alias}\\.${col}\\b`, "g"), `${correctTable}.${col}`);
  }

  // Handle "no such column: col" — LLM added a column that doesn't exist in the queried table
  const bareMatch = errorMsg.match(/no such column: (\w+)$/);
  if (bareMatch) {
    const col = bareMatch[1];
    // Remove WHERE / AND conditions referencing this phantom column
    const repaired = sql
      .replace(new RegExp(`\\bWHERE\\s+${col}\\s*[=<>!]+\\s*\\S+`, "i"), "")
      .replace(new RegExp(`\\bAND\\s+${col}\\s*[=<>!]+\\s*\\S+`, "i"), "")
      .trim();
    return repaired !== sql ? repaired : null;
  }

  return null;
};

export const createDatabaseQueryTool = (sqlitePath: string): ToolDefinition => ({
  name: "database_query",
  description: "Run SELECT queries against the product catalog SQLite database.",
  parameters: '{ "sql": "string — SELECT query only" }',
  cacheTtlSec: readCacheTtl("databaseQuery", 60),
  execute: async ({ sql }) => {
    const query = normalizeTableNames(normalizeCategoryFilters(String(sql).trim()));
    if (!query.toUpperCase().startsWith("SELECT")) {
      throw new Error("Only SELECT queries are allowed");
    }
    const db = getSqliteDb(sqlitePath);
    let current = query;
    let firstErr: unknown = null;
    for (let attempt = 0; attempt <= 2; attempt++) {
      try {
        const rows = db.prepare(current).all();
        return JSON.stringify(rows);
      } catch (err) {
        if (attempt === 0) firstErr = err;
        const errMsg = err instanceof Error ? err.message : String(err);
        const repaired = repairAliasError(current, errMsg);
        if (!repaired || repaired === current) throw firstErr;
        current = repaired;
      }
    }
    throw firstErr;
  },
});
