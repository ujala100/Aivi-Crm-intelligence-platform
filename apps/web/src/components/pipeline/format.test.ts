import { expect, it } from "vitest";
import { formatAgo, formatDate, formatInr, formatPhone, formatPlan, formatStageInText, formatStateCode, istDay } from "./format";

it.each([
  [0, "INR 0"],
  [18_000, "INR 18,000"],
  [99_999, "INR 99,999"],
  [249_999, "INR 2.50 L"],
  [9_999_999, "INR 1.00 Cr"],
  [68_200_000, "INR 6.82 Cr"]
])("formats %d as %s", (amount, expected) => {
  expect(formatInr(amount)).toBe(expected);
});

it("hides the middle of a phone number", () => {
  expect(formatPhone("+91 90000 00123")).toBe("+91 90*** **123");
  expect(formatPhone("9000000123")).toBe("+91 90*** **123");
  expect(formatPhone("12345")).toBe("*****");
  expect(formatPhone(null)).toBe("No phone");
});

it("uses the Indian calendar day, not the browser's", () => {
  // 19:00 UTC is already 00:30 the next day in India.
  expect(istDay(new Date("2026-12-25T19:00:00Z"))).toBe("2026-12-26");
  expect(formatDate("2026-12-25T19:00:00Z")).toBe("26 Dec 2026");
});

it("takes plans from the shared price list for that workspace only", () => {
  expect(formatPlan("campus", "pro_flagship")).toBe("Pro Flagship (INR 2.50 L)");
  expect(formatPlan("hmw", "pro_flagship")).toBe("pro_flagship");
  expect(formatPlan("hmw", null)).toBe("No plan");
});

it("shortens the time since the last activity", () => {
  const now = new Date("2026-12-26T06:00:00Z");
  expect(formatAgo("2026-12-26T05:30:00Z", now)).toBe("Just now");
  expect(formatAgo("2026-12-26T01:00:00Z", now)).toBe("5h ago");
  expect(formatAgo("2026-12-23T05:00:00Z", now)).toBe("3d ago");
});

it("shortens known states and leaves anything else as it was saved", () => {
  expect(formatStateCode("Uttar Pradesh")).toBe("UP");
  expect(formatStateCode(" tamil nadu ")).toBe("TN");
  expect(formatStateCode("Nepal")).toBe("Nepal");
  expect(formatStateCode(null)).toBeNull();
});

it("names a stage inside a sentence in each workspace's words", () => {
  expect(formatStageInText("campus", 1)).toBe("Stage 1 (Start)");
  expect(formatStageInText("hmw", 1)).toBe("Stage 1 (Start)");
  expect(formatStageInText("campus", 6)).toBe("Stage 6 (MOU Sent)");
  expect(formatStageInText("hmw", 6)).toBe("Stage 6 (Proposal / MOU Sent)");
});
