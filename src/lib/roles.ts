// Client-safe role helpers. The server and the database enforce access; these
// only decide which page to open and which links to show.
export const APP_ROLES = ["user", "mediator", "admin"] as const;
export type AppRole = (typeof APP_ROLES)[number];

export const DEMO_ROLES = APP_ROLES;
export type DemoRole = AppRole;

export function isDemoRole(value: unknown): value is DemoRole {
  return typeof value === "string" && (DEMO_ROLES as readonly string[]).includes(value);
}

export type StaffPage = "dashboard" | "desk" | "admin";

/** Which signed-in page a set of roles may open. */
export function canOpen(page: StaffPage, roles: readonly AppRole[]): boolean {
  if (page === "dashboard") return true;
  if (page === "desk") return roles.includes("mediator") || roles.includes("admin");
  return roles.includes("admin");
}

/** Where someone lands after signing in. */
export function homeFor(roles: readonly AppRole[]): "/dashboard" | "/desk" | "/admin" {
  if (roles.includes("admin")) return "/admin";
  if (roles.includes("mediator")) return "/desk";
  return "/dashboard";
}

/** Roles each seeded demo account holds. */
export const DEMO_ACCOUNT_ROLES: Record<DemoRole, AppRole[]> = {
  user: ["user"],
  mediator: ["user", "mediator"],
  admin: ["user", "admin"],
};
