import assert from "node:assert/strict";
import { test } from "node:test";
import {
  createSingleFlight,
  getLoginPath,
  getTokenExpiryMs,
  isAuthEndpoint,
  isDefinitiveRefreshFailure,
  tokenNeedsRefresh,
} from "./authSessionUtils.js";

const tokenWithExpiry = (exp) => `header.${Buffer.from(JSON.stringify({ exp })).toString("base64url")}.signature`;

test("reads JWT expiry and treats malformed tokens as requiring recovery", () => {
  assert.equal(getTokenExpiryMs(tokenWithExpiry(2_000)), 2_000_000);
  assert.equal(getTokenExpiryMs("bad.token"), null);
  assert.equal(tokenNeedsRefresh("bad.token", 0), true);
});

test("refreshes only within the expiry safety window", () => {
  const token = tokenWithExpiry(100);
  assert.equal(tokenNeedsRefresh(token, 38_000), false);
  assert.equal(tokenNeedsRefresh(token, 40_000), true);
  assert.equal(tokenNeedsRefresh(token, 101_000), true);
});

test("only definitive refresh failures end a session", () => {
  assert.equal(isDefinitiveRefreshFailure({ response: { status: 403 } }), true);
  assert.equal(isDefinitiveRefreshFailure({ response: { status: 503 } }), false);
  assert.equal(isDefinitiveRefreshFailure({ code: "ERR_NETWORK" }), false);
});

test("tenant and management auth endpoints never enter response refresh flow", () => {
  assert.equal(isAuthEndpoint("https://api.local/api/tenant/user/login"), true);
  assert.equal(isAuthEndpoint("/tenant/user/verify-otp"), true);
  assert.equal(isAuthEndpoint("/management/refresh-token"), true);
  assert.equal(isAuthEndpoint("/messages/send"), false);
});

test("login destinations are selected from trusted auth context", () => {
  assert.equal(getLoginPath("management", "/dashboard"), "/management/login");
  assert.equal(getLoginPath("tenant", "/management/login"), "/login");
  assert.equal(getLoginPath(null, "/organizations/1"), "/management/login");
  assert.equal(getLoginPath(null, "https://evil.example"), "/login");
});

test("concurrent recovery calls share one task and allow later recovery", async () => {
  const singleFlight = createSingleFlight();
  let calls = 0;
  let release;
  const task = () => {
    calls += 1;
    return new Promise((resolve) => { release = resolve; });
  };
  const first = singleFlight(task);
  const second = singleFlight(task);
  await Promise.resolve();
  assert.equal(calls, 1);
  release("fresh");
  assert.deepEqual(await Promise.all([first, second]), ["fresh", "fresh"]);
  assert.equal(await singleFlight(async () => "again"), "again");
});
