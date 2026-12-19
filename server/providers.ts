import { check, demo } from "./db.ts";
type Service = "OTP" | "SMS" | "WHATSAPP" | "PAYMENTS";
export function configured(service: Service) {
  const prefix = "PG_" + service;
  return (
    !demo &&
    process.env.NODE_ENV === "production" &&
    process.env[prefix + "_ENABLED"] === "yes" &&
    !!process.env[prefix + "_TOKEN"] &&
    !!process.env[prefix + "_URL"]?.startsWith("https://")
  );
}
export async function gateway(service: Service, payload: object) {
  check(configured(service), "Provider disabled");
  const prefix = "PG_" + service;
  const response = await fetch(process.env[prefix + "_URL"]!, {
    method: "POST",
    signal: AbortSignal.timeout(8000),
    redirect: "error",
    cache: "no-store",
    headers: {
      Authorization: "Bearer " + process.env[prefix + "_TOKEN"],
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  check(response.ok, "Provider unavailable");
  return (await response.json()) as Record<string, unknown>;
}
