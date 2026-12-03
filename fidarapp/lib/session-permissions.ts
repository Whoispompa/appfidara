export const ORGANIZATION_ROLES = {
  owner: 1,
  admin: 2,
  manager: 3,
  employee: 4,
} as const;

type SessionRole = {
  roleId?: unknown;
  role?: unknown;
};

const roleNames: Record<string, number> = {
  Owner: ORGANIZATION_ROLES.owner,
  Admin: ORGANIZATION_ROLES.admin,
  Manager: ORGANIZATION_ROLES.manager,
  Employee: ORGANIZATION_ROLES.employee,
};

export function resolveOrganizationRoleId(session: SessionRole) {
  if (
    typeof session.roleId === "number" &&
    Object.values(ORGANIZATION_ROLES).includes(
      session.roleId as (typeof ORGANIZATION_ROLES)[keyof typeof ORGANIZATION_ROLES],
    )
  ) {
    return session.roleId;
  }

  if (typeof session.role === "number") return session.role;
  if (typeof session.role === "string") return roleNames[session.role] ?? null;
  return null;
}

export function canManageTeam(session: SessionRole) {
  const roleId = resolveOrganizationRoleId(session);
  return roleId === ORGANIZATION_ROLES.owner || roleId === ORGANIZATION_ROLES.admin;
}

export function canManageLocations(session: SessionRole) {
  const roleId = resolveOrganizationRoleId(session);
  return (
    roleId === ORGANIZATION_ROLES.owner ||
    roleId === ORGANIZATION_ROLES.admin ||
    roleId === ORGANIZATION_ROLES.manager
  );
}
