import pg from "pg";
const url = process.env.DATABASE_URL || "";
// Neon / hosted Postgres need SSL; local Postgres does not.
export const pool = new pg.Pool({ connectionString: url, ssl: url.includes("localhost") || url.includes("@db:") ? false : { rejectUnauthorized: false } });
export const q = <T = any>(text: string, params: unknown[] = []) => pool.query(text, params).then(r => r.rows as T[]);
