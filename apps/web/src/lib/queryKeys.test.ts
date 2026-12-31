import { expect, it } from "vitest";
import { queryKeys } from "./queryKeys";

it("starts every key with the user and the workspace", () => {
  const keys = [
    queryKeys.workspace("u1", "hmw"),
    queryKeys.teamMembers("u1", "hmw"),
    queryKeys.accounts("u1", "hmw"),
    queryKeys.accountList("u1", "hmw", { page: 1 }),
    queryKeys.stageAccounts("u1", "hmw", 1),
    queryKeys.account("u1", "hmw", "7"),
    queryKeys.accountCalls("u1", "hmw", "7"),
    queryKeys.stageCounts("u1", "hmw"),
    queryKeys.analyticsSummary("u1", "hmw")
  ];
  expect(keys).toHaveLength(Object.keys(queryKeys).length);
  for (const key of keys) expect(key.slice(0, 4)).toEqual(["user", "u1", "workspace", "hmw"]);
});
