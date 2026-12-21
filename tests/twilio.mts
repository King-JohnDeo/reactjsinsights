import { test } from "node:test";
import assert from "node:assert/strict";
import {
  indianNumber,
  twilioSettings,
  twilioVerify,
} from "../server/twilio.ts";
const config = {
  apiKey: "SK" + "a".repeat(32),
  secret: "fixture",
  service: "VA" + "b".repeat(32),
};
const sid = "VE" + "c".repeat(32);
const mobile = "9000000001";
test("Twilio requires explicit production configuration", () => {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "production",
    PG_OTP_ENABLED: "yes",
    PG_OTP_PROVIDER: "twilio",
    TWILIO_VERIFY_SERVICE_SID: config.service,
    TWILIO_API_KEY_SID: config.apiKey,
    TWILIO_API_KEY_SECRET: config.secret,
  };
  assert.deepEqual(twilioSettings(env), config);
  for (const missing of Object.keys(env))
    assert.equal(twilioSettings({ ...env, [missing]: undefined }), undefined);
  assert.equal(twilioSettings({ ...env, NODE_ENV: "development" }), undefined);
});
test("Indian mobile normalization rejects unsupported numbers", () => {
  assert.equal(indianNumber("+91 " + mobile), mobile);
  assert.throws(() => indianNumber("+1" + mobile));
  assert.throws(() => indianNumber("1234567890"));
});
test("SMS start and check are bound to service, destination and verification SID", async () => {
  let calls = 0;
  const provider = twilioVerify(config, async (url, options) => {
    const start = calls++ === 0;
    assert.equal(
      String(url),
      "https://verify.twilio.com/v2/Services/" +
        config.service +
        (start ? "/Verifications" : "/VerificationCheck"),
    );
    assert.equal(options?.method, "POST");
    const body = options?.body as URLSearchParams;
    if (start) {
      assert.equal(body.get("To"), "+91" + mobile);
      assert.equal(body.get("Channel"), "sms");
    } else {
      assert.equal(body.get("VerificationSid"), sid);
      assert.equal(body.get("Code"), "123456");
    }
    return Response.json({
      sid,
      to: "+91" + mobile,
      status: start ? "pending" : "approved",
      service_sid: config.service,
    });
  });
  assert.equal(await provider.start(mobile), sid);
  assert.equal(await provider.verify(mobile, sid, "123456"), true);
  assert.equal(await provider.verify(mobile, sid, "12"), false);
  assert.equal(calls, 2);
});
test("pending, expired, mismatched and failed checks never approve login", async () => {
  for (const change of [
    { status: "pending" },
    { to: "+919000000002" },
    { service_sid: "different" },
    { sid: "different" },
  ]) {
    const provider = twilioVerify(config, async () =>
      Response.json({
        status: "approved",
        to: "+91" + mobile,
        service_sid: config.service,
        sid,
        ...change,
      }),
    );
    assert.equal(await provider.verify(mobile, sid, "123456"), false);
  }
  assert.equal(
    await twilioVerify(
      config,
      async () => new Response(null, { status: 404 }),
    ).verify(mobile, sid, "123456"),
    false,
  );
  await assert.rejects(
    twilioVerify(
      config,
      async () => new Response(null, { status: 503 }),
    ).verify(mobile, sid, "123456"),
    /unavailable/,
  );
});
