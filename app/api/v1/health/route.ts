import { connection } from "next/server";
import { pingMongo } from "@/server/mongo";

export async function GET() {
  await connection();
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await pingMongo(), { headers });
  } catch (error) {
    // Only log a category. Driver error messages may contain sensitive data.
    const code =
      error instanceof Error && "code" in error ? error.code : undefined;
    const reason =
      !process.env.MONGODB_URI?.trim() && process.env.NODE_ENV === "production"
        ? "missing_uri"
        : code === 18 || code === 8000
          ? "authentication"
          : code === 13
            ? "authorization"
            : error instanceof Error &&
                (error.name === "MongoParseError" ||
                  error.message === "Invalid MongoDB configuration")
              ? "invalid_uri"
              : error instanceof Error &&
                  /ServerSelection|Network/.test(error.name)
                ? "network_or_access_list"
                : "connection";
    console.error(JSON.stringify({ event: "atlas_health_failed", reason }));
    return Response.json(
      { ok: false, error: "Database unavailable" },
      { status: 503, headers },
    );
  }
}
