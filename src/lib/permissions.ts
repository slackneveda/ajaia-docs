export type Role = "owner" | "editor" | "viewer";
export type Capability = "view" | "edit" | "manage";

const CAPABILITIES: Record<Role, readonly Capability[]> = {
  owner: ["view", "edit", "manage"],
  editor: ["view", "edit"],
  viewer: ["view"],
};

export function can(role: Role | null | undefined, capability: Capability): boolean {
  return !!role && CAPABILITIES[role].includes(capability);
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  editor: "Can edit",
  viewer: "Can view",
};
