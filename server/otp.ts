import type { mongo } from "mongoose";
import { hash, token } from "./db.ts";
import { twilioSettings, twilioVerify } from "./twilio.ts";
import { configured, gateway } from "./providers.ts";

export function otpProvider() {
  const settings = twilioSettings();
  if (settings) return twilioVerify(settings);
  if (process.env.PG_OTP_PROVIDER && process.env.PG_OTP_PROVIDER !== "custom")
    return;
  if (!configured("OTP")) return;
  return {
    async start(mobile: string) {
      await gateway("OTP", { action: "otp", mobile });
      return "custom";
    },
    async verify(mobile: string, sid: string, code: string) {
      if (sid !== "custom") return false;
      const result = await gateway("OTP", { action: "verify", mobile, code });
      return result.verified === true && result.mobile === mobile;
    },
  };
}
type Provider = NonNullable<ReturnType<typeof otpProvider>>;
export const challengeSeconds = 300;
export async function beginOtp(
  db: mongo.Db,
  mobile: string,
  provider: Provider,
  session?: mongo.ClientSession,
) {
  const challenge = token();
  const now = Date.now();
  const hour = Math.floor(now / 3600000);
  const users = db.collection("users");
  // Reserve an SMS slot atomically across all server instances.
  const account = await users.findOneAndUpdate(
    {
      active: true,
      mobile,
      $and: [
        { $or: [{ otpHour: { $ne: hour } }, { otpCount: { $lt: 5 } }] },
        {
          $or: [
            { "otp.retryAfter": { $exists: false } },
            { "otp.retryAfter": { $lte: new Date(now) } },
          ],
        },
      ],
    },
    [
      {
        $set: {
          otpHour: hour,
          otpCount: {
            $cond: [{ $eq: ["$otpHour", hour] }, { $add: ["$otpCount", 1] }, 1],
          },
          otp: {
            key: hash(challenge),
            attempts: 0,
            retryAfter: new Date(now + 60000),
            expires: new Date(now + challengeSeconds * 1000),
          },
        },
      },
    ],
    { session, projection: { _id: 1 } },
  );
  // Keep the same public response for unknown, suspended and throttled accounts.
  if (account) {
    const sid = await provider.start(mobile);
    await users.updateOne(
      { _id: account._id, "otp.key": hash(challenge) },
      { $set: { "otp.sid": sid } },
      { session },
    );
  }
  return challenge;
}
export async function confirmOtp(
  db: mongo.Db,
  mobile: string,
  challenge: string,
  code: string,
  provider: Provider,
  session?: mongo.ClientSession,
) {
  if (!/^[a-f0-9]{64}$/.test(challenge) || !/^\d{6}$/.test(code)) return false;
  const users = db.collection("users");
  const filter = {
    active: true,
    mobile,
    "otp.key": hash(challenge),
    "otp.expires": { $gt: new Date() },
    "otp.sid": { $type: "string" as const },
  };
  const user = await users.findOneAndUpdate(
    { ...filter, "otp.attempts": { $lt: 5 } },
    { $inc: { "otp.attempts": 1 } },
    { session, projection: { "otp.sid": 1 } },
  );
  if (!user || !(await provider.verify(mobile, user.otp.sid, code)))
    return false;
  const consumed = await users.updateOne(
    { ...filter, _id: user._id, "otp.expires": { $gt: new Date() } },
    { $unset: { "otp.key": "", "otp.sid": "" } },
    { session },
  );
  return consumed.modifiedCount === 1;
}
