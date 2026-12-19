import mongoose, { type Connection } from "mongoose";
import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { resolve } from "node:path";

export const databaseName = "pg360";

function uriFromEnv() {
  let uri = process.env.MONGODB_URI;
  // The local workspace has a shared .env.local above the Next app.
  // Never read neighboring files on a deployed server.
  if (!uri && process.env.NODE_ENV !== "production" && !process.env.VERCEL) {
    try {
      const env = readFileSync(
        /* turbopackIgnore: true */ resolve(process.cwd(), "../.env.local"),
        "utf8",
      );
      uri = parseEnv(env).MONGODB_URI;
    } catch {
      /* Handled below without exposing paths or secrets. */
    }
  }
  if (!uri || !/^mongodb(\+srv)?:\/\//.test(uri) || /[<>]/.test(uri)) {
    throw new Error("Invalid MongoDB configuration");
  }
  return uri;
}

type Pool = { pending?: Promise<Connection> };
const scope = globalThis as typeof globalThis & { pg360Mongo?: Pool };
const pool = (scope.pg360Mongo ??= {});

export function connectMongo(): Promise<Connection> {
  if (!pool.pending) {
    const connection = mongoose.createConnection();
    connection.on("error", () =>
      console.error('{"event":"mongo_connection_error"}'),
    );
    const pending = (async () => {
      await connection.openUri(uriFromEnv(), {
        dbName: databaseName,
        appName: "PG360",
        minPoolSize: 0,
        maxPoolSize: 5,
        maxIdleTimeMS: 60000,
        serverSelectionTimeoutMS: 8000,
        connectTimeoutMS: 6000,
        waitQueueTimeoutMS: 5000,
        socketTimeoutMS: 15000,
        bufferCommands: false,
        autoIndex: false,
        autoCreate: false,
      });
      return connection;
    })();
    pool.pending = pending;
    const forget = () => {
      if (pool.pending === pending) delete pool.pending;
    };
    connection.once("close", forget);
    void pending.catch(async () => {
      forget();
      await connection.destroy().catch(() => undefined);
    });
  }
  return pool.pending;
}

export async function pingMongo() {
  const { db } = await connectMongo();
  if (
    !db ||
    db.databaseName !== databaseName ||
    (await db.command({ ping: 1 })).ok !== 1
  )
    throw new Error("Database unavailable");
  return { ok: true, database: databaseName };
}
