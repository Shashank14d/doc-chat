import pg from "pg";
const url = process.env.DATABASE_URL || "";
export const pool = new pg.Pool({
  connectionString: url,
  ssl: url.includes("localhost") || url.includes("@db:") ? false : { rejectUnauthorized: false },
  max: 5,
  idleTimeoutMillis: 30000,
});
// Neon closes idle connections. Log it instead of crashing the server.
pool.on("error", (err) => console.error("DB pool error (ignored):", err.message));
export const q = <T = any>(text: string, params: unknown[] = []) => pool.query(text, params).then(r => r.rows as T[]);
