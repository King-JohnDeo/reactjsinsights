import { check } from "./db.ts";

export function twilioSettings(env: NodeJS.ProcessEnv = process.env) {
  const service = env.TWILIO_VERIFY_SERVICE_SID?.trim();
  const apiKey = env.TWILIO_API_KEY_SID?.trim();
  const secret = env.TWILIO_API_KEY_SECRET?.trim();
  if (
    env.NODE_ENV !== "production" ||
    env.PG_OTP_ENABLED !== "yes" ||
    env.PG_OTP_PROVIDER !== "twilio" ||
    !service ||
    !/^VA[a-fA-F0-9]{32}$/.test(service) ||
    !apiKey ||
    !/^SK[a-fA-F0-9]{32}$/.test(apiKey) ||
    !secret
  )
    return;
  return { service, apiKey, secret };
}

export function indianNumber(input: string) {
  const number = input.trim().replace(/[ -]/g, "").replace(/^\+91/, "");
  check(
    /^[6-9]\d{9}$/.test(number),
    "Enter a valid 10-digit Indian mobile number.",
  );
  return number;
}

export function twilioVerify(
  settings: NonNullable<ReturnType<typeof twilioSettings>>,
  request: typeof fetch = fetch,
) {
  async function post(
    path: "Verifications" | "VerificationCheck",
    params: Record<string, string>,
  ) {
    const res = await request(
      "https://verify.twilio.com/v2/Services/" + settings.service + "/" + path,
      {
        method: "POST",
        redirect: "error",
        cache: "no-store",
        signal: AbortSignal.timeout(8000),
        headers: {
          Authorization:
            "Basic " +
            Buffer.from(settings.apiKey + ":" + settings.secret).toString(
              "base64",
            ),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(params),
      },
    );
    if (path === "VerificationCheck" && res.status === 404) return null;
    check(
      res.ok,
      res.status === 429
        ? "Please wait before trying again."
        : "Mobile verification is temporarily unavailable.",
    );
    return (await res.json()) as Record<string, unknown>;
  }
  return {
    async start(mobile: string) {
      const to = "+91" + indianNumber(mobile);
      const data = await post("Verifications", { To: to, Channel: "sms" });
      check(
        data?.status === "pending" &&
          data.service_sid === settings.service &&
          data.to === to &&
          typeof data.sid === "string" &&
          /^VE[a-fA-F0-9]{32}$/.test(data.sid),
        "Could not start verification.",
      );
      return data.sid;
    },
    async verify(mobile: string, sid: string, code: string) {
      if (!/^VE[a-fA-F0-9]{32}$/.test(sid) || !/^\d{6}$/.test(code))
        return false;
      const data = await post("VerificationCheck", {
        VerificationSid: sid,
        Code: code,
      });
      return (
        data?.status === "approved" &&
        data.service_sid === settings.service &&
        data.sid === sid &&
        data.to === "+91" + indianNumber(mobile)
      );
    },
  };
}
