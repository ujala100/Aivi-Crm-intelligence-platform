// TODO(Kiran): temporary. Delete with mockAuth.tsx.
import type { SessionUser } from "@/lib/access";

/** Invented people. The .invalid domain can never receive email. */
export const MOCK_USERS: readonly SessionUser[] = [
  {
    uid: "mock_super_admin",
    email: "founder.mock@example.invalid",
    fullName: "Meera Iyer",
    role: "super_admin",
    assignedProducts: ["campus", "hmw"]
  },
  {
    uid: "mock_admin",
    email: "admin.mock@example.invalid",
    fullName: "Alok Verma",
    role: "admin",
    assignedProducts: ["campus", "hmw"]
  },
  {
    uid: "mock_rep_1",
    email: "rep1.mock@example.invalid",
    fullName: "Rohan Kapoor",
    role: "associate",
    assignedProducts: ["campus", "hmw"]
  },
  {
    uid: "mock_rep_2",
    email: "rep2.mock@example.invalid",
    fullName: "Neha Kulkarni",
    role: "associate",
    assignedProducts: ["campus"]
  }
];
