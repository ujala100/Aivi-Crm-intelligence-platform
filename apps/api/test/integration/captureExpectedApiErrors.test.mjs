import assert from "node:assert/strict";
import test from "node:test";
import { captureExpectedApiErrors } from "./captureExpectedApiErrors.mjs";
import { harness } from "../postgres/driverDoubles.mjs";

test("matches the sanitized query failure delivered to the API handler", async () => {
  const {guard,pool}=harness("callback");
  try {
    await captureExpectedApiErrors(["PostgreSQL test guard rejected query"], async () => {
      await assert.rejects(guard.transaction(async db => {
        pool.fail="query";
        return db.query("synthetic");
      }), error => {
        console.error("[request-1] Unhandled API error:",error);
        return error.checkpoint==="query" && !error.cause;
      });
    });
  } finally {
    await guard.close();
  }
});

test("captures only the expected controlled API error logs", async () => {
  const originalError = console.error;
  const forwarded = [];
  console.error = (...args) => forwarded.push(args);

  try {
    await captureExpectedApiErrors(["controlled fault"], async () => {
      console.error("[request-1] Unhandled API error:", new Error("controlled fault"));
      console.error("[request-2] Unhandled API error:", new Error("unexpected"));
      console.error("[request-3] Unhandled API error:", new Error("controlled fault"));
    });

    assert.equal(forwarded.length, 2);
    assert.equal(forwarded[0][1].message, "unexpected");
    assert.equal(forwarded[1][1].message, "controlled fault");
  } finally {
    console.error = originalError;
  }
});

test("fails when an expected controlled API error log is missing", async () => {
  await assert.rejects(
    captureExpectedApiErrors(["controlled fault"], async () => {}),
    /expected controlled API error logs were not observed/
  );
});
