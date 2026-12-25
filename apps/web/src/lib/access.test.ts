import { describe, expect, it } from "vitest";
import { getAllowedWorkspaces } from "./access";

describe("getAllowedWorkspaces", () => {
  it("shows a super_admin every workspace, whatever is assigned", () => {
    expect(getAllowedWorkspaces({ role: "super_admin", assignedProducts: [] })).toEqual(["campus", "hmw"]);
  });

  it.each(["admin", "associate"] as const)("limits an %s to assigned products", (role) => {
    expect(getAllowedWorkspaces({ role, assignedProducts: ["hmw"] })).toEqual(["hmw"]);
    expect(getAllowedWorkspaces({ role, assignedProducts: ["hmw", "campus"] })).toEqual(["campus", "hmw"]);
    expect(getAllowedWorkspaces({ role, assignedProducts: [] })).toEqual([]);
  });

  it("ignores products the app doesn't know", () => {
    expect(getAllowedWorkspaces({ role: "associate", assignedProducts: ["other", "campus"] })).toEqual(["campus"]);
  });
});
