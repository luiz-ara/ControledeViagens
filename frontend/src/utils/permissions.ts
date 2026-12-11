let permissionsCache: string[] | null = null;
let roleCache: string | null | undefined;

export function clearPermissionCache(): void {
  permissionsCache = null;
  roleCache = undefined;
}

export function getStoredPermissions(): string[] {
  if (permissionsCache) return permissionsCache;
  try {
    const parsed = JSON.parse(localStorage.getItem('permissions') || '[]');
    permissionsCache = Array.isArray(parsed) ? parsed : [];
  } catch {
    permissionsCache = [];
  }
  return permissionsCache;
}

export function getStoredRole(): string | null {
  if (roleCache !== undefined) return roleCache;
  roleCache = localStorage.getItem('role');
  return roleCache;
}

export function hasPermission(perm: string): boolean {
  const role = getStoredRole();
  if (role === 'admin' || role === 'Admin') return true;
  return getStoredPermissions().includes(perm);
}

export function hasAnyPermission(perms: string[]): boolean {
  return perms.some((p) => hasPermission(p));
}

/** Catálogo de veículos: gestores/admin ou quem pode manter a frota */
export function canAccessVehicleCatalog(): boolean {
  const role = getStoredRole() ?? '';
  if (role === 'admin' || role === 'Admin' || role === 'manager' || role === 'gerente') {
    return hasPermission('vehicles:read');
  }
  return (
    hasPermission('vehicles:read') &&
    (hasPermission('vehicles:update') || hasPermission('employees:read_all'))
  );
}

/** Página de funcionários: lista completa ou apenas o próprio cadastro */
export function canAccessEmployeesPage(): boolean {
  return (
    hasPermission('employees:read') ||
    hasPermission('employees:read_own') ||
    hasPermission('employees:read_all')
  );
}
