import { describe, expect, it } from "vitest";

import { canOpen, DEMO_ACCOUNT_ROLES, homeFor, isDemoRole } from "@/lib/roles";

describe("demo sign-in roles", () => {
  it("accepts only the three seeded demo accounts", () => {
    expect(isDemoRole("user")).toBe(true);
    expect(isDemoRole("mediator")).toBe(true);
    expect(isDemoRole("admin")).toBe(true);
    expect(isDemoRole("superadmin")).toBe(false);
    expect(isDemoRole("someone@campus.edu")).toBe(false);
    expect(isDemoRole(undefined)).toBe(false);
  });

  it("gives each demo account only its own role on top of user", () => {
    expect(DEMO_ACCOUNT_ROLES.user).toEqual(["user"]);
    expect(DEMO_ACCOUNT_ROLES.mediator).not.toContain("admin");
    expect(DEMO_ACCOUNT_ROLES.admin).toContain("admin");
  });
});

describe("role gating of pages", () => {
  it("lets a plain user open only their own dashboard", () => {
    expect(canOpen("dashboard", ["user"])).toBe(true);
    expect(canOpen("desk", ["user"])).toBe(false);
    expect(canOpen("admin", ["user"])).toBe(false);
  });

  it("lets a mediator open the desk but not admin", () => {
    expect(canOpen("desk", ["user", "mediator"])).toBe(true);
    expect(canOpen("admin", ["user", "mediator"])).toBe(false);
  });

  it("lets an admin open admin", () => {
    expect(canOpen("admin", ["user", "admin"])).toBe(true);
  });

  it("sends each role to its own page after sign-in", () => {
    expect(homeFor(["user"])).toBe("/dashboard");
    expect(homeFor(["user", "mediator"])).toBe("/desk");
    expect(homeFor(["user", "admin"])).toBe("/admin");
    expect(homeFor([])).toBe("/dashboard");
  });
});
