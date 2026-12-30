import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { SessionContext, useSignedInSession, type SignedInSession } from "@/lib/session";
import { RolePreview } from "./RolePreview";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiClient", () => {
  const api = { get };
  return { useApiClient: () => api };
});
const session: SignedInSession = {
  status: "signed_in",
  user: {uid:"manager", fullName:"Real Manager", email:"manager@example.invalid", role:"admin", assignedProducts:["campus"]},
  getAccessToken: vi.fn(), signOut: vi.fn()
};
function Identity() {
  const {user} = useSignedInSession();
  return <span>{user.uid} {user.role}</span>;
}
function tree(role: SignedInSession["user"]["role"], workspace: "campus" | "hmw" = "campus") {
  return <SessionContext value={{...session, user:{...session.user,role}}}>
    <RolePreview workspace={workspace}><Identity /></RolePreview>
  </SessionContext>;
}
beforeEach(() => {
  vi.stubEnv("VITE_USE_MOCK_AUTH","false");
  get.mockReset();
  const users = ["a","b","other"].map(uid => ({uid,fullName:uid,role:"associate",
    assignedProducts:[uid === "other" ? "hmw" : "campus"]}));
  const lead = (name: string, stage: number, assigned_rep_uid: string | null, workspace="campus") =>
    ({name, stage, assigned_rep_uid, workspace, account_id:name});
  get.mockResolvedValueOnce({data:{users}})
    .mockResolvedValueOnce({data:{accounts:[lead("Owned",2,"a"),lead("Foreign",1,"b"),lead("Wrong",1,null,"hmw")]},meta:{pagination:{totalPages:2}}})
    .mockResolvedValueOnce({data:{accounts:[lead("Open",1,null),lead("Unassigned",3,null)]},meta:{pagination:{totalPages:2}}});
});
afterEach(() => vi.unstubAllEnvs());
it("denies associate simulation and out-of-scope admin previews", () => {
  const view = render(tree("associate"));
  expect(screen.queryByText("Preview associate view")).toBeNull();
  view.rerender(tree("admin","hmw"));
  expect(screen.queryByText("Preview associate view")).toBeNull();
  expect(get).not.toHaveBeenCalled();
});
it.each(["admin","super_admin"] as const)("filters locally without changing the %s session", async role => {
  render(tree(role));
  fireEvent.click(screen.getByText("Preview associate view"));
  const select = await screen.findByRole("combobox");
  expect(screen.queryByRole("option",{name:"other"})).toBeNull();
  fireEvent.change(select,{target:{value:"a"}});
  expect(screen.getByText("Owned")).toBeInTheDocument();
  expect(screen.getByText("Open")).toBeInTheDocument();
  for(const label of ["Wrong","Unassigned","Foreign"]) expect(screen.queryByText(label)).toBeNull();
  fireEvent.change(select,{target:{value:"b"}});
  expect(screen.getByText("Foreign")).toBeInTheDocument();
  expect(screen.queryByText("Owned")).toBeNull();
  expect(get).toHaveBeenCalledTimes(3);
  fireEvent.click(screen.getByText("Exit preview"));
  expect(screen.getByText("manager "+role)).toBeInTheDocument();
  expect(session.signOut).not.toHaveBeenCalled();
});
it("drops the preview on loss of administrator status",async () => {
  const view=render(tree("admin"));
  fireEvent.click(screen.getByText("Preview associate view"));
  await screen.findByRole("combobox");
  view.rerender(tree("associate"));
  expect(screen.queryByRole("combobox")).toBeNull();
  expect(screen.getByText("manager associate")).toBeInTheDocument();
});
