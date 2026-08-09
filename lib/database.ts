import { createClient } from "@libsql/client";
import { mkdirSync } from "node:fs";
import path from "node:path";

const dataDirectory = path.join(process.cwd(), ".data");
mkdirSync(dataDirectory, { recursive: true });

const client = createClient({
  url: `file:${path.join(dataDirectory, "senopati-irsplanner.db")}`,
});

let initialized: Promise<void> | undefined;

export async function database() {
  if (!initialized) {
    initialized = client
      .execute(
        `CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL, updated_at TEXT NOT NULL)`,
      )
      .then(() => undefined);
  }
  await initialized;
  return client;
}
