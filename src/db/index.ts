import "server-only";
import { drizzle, type MySql2Database } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import * as schema from "./schema";
import { env } from "@/lib/env";

export type DB = MySql2Database<typeof schema>;

const globalForDb = globalThis as unknown as { matrixPool?: mysql.Pool; matrixDb?: DB };

/** Conexión única (reutilizada entre recargas en desarrollo). */
export function db(): DB {
  if (globalForDb.matrixDb) return globalForDb.matrixDb;
  const pool =
    globalForDb.matrixPool ??
    mysql.createPool({ uri: env().DATABASE_URL, connectionLimit: 10, timezone: "Z" });
  globalForDb.matrixPool = pool;
  const instance: DB = drizzle({ client: pool, schema, mode: "default" }) as unknown as DB;
  globalForDb.matrixDb = instance;
  return instance;
}

export { schema };
