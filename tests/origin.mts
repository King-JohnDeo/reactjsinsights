import { test } from "node:test";
import assert from "node:assert/strict";
import {
  acceptsOrigin,
  localDemo,
  productionOrigin,
  trustedOrigin,
} from "../server/origin.ts";
const production: NodeJS.ProcessEnv = {
  NODE_ENV: "production",
  VERCEL_ENV: "production",
  PG_DEMO: "1",
};
test("only the exact production origin is accepted by default", () => {
  assert.equal(acceptsOrigin(productionOrigin, production), true);
  for (const other of [
    null,
    "",
    "null",
    "https://other.vercel.app",
    productionOrigin + ".invalid",
    "http://reactjsinsights.vercel.app",
    "http://localhost:3000",
  ])
    assert.equal(acceptsOrigin(other, production), false);
  assert.equal(localDemo(production), false);
});
test("normalize configured origins without trusting wildcards or URL paths", () => {
  assert.equal(
    trustedOrigin({ ...production, PG_ORIGIN: " " + productionOrigin + "/ " }),
    productionOrigin,
  );
  for (const value of [
    "*",
    "http://unsafe.invalid",
    "https://user@example.com",
    productionOrigin + "/login",
  ])
    assert.equal(trustedOrigin({ ...production, PG_ORIGIN: value }), "");
  assert.equal(trustedOrigin({ ...production, VERCEL_ENV: "preview" }), "");
});
test("development sign-in stays local even with production settings", () => {
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "development",
    PG_DEMO: "1",
    PG_ORIGIN: productionOrigin,
  };
  assert.equal(localDemo(env), true);
  assert.equal(acceptsOrigin(productionOrigin, env), false);
  assert.equal(acceptsOrigin("http://localhost:3000", env), true);
  assert.equal(localDemo({ ...env, VERCEL: "1" }), false);
});
