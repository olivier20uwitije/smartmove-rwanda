import { prisma } from '../src/config/database.js';
import {
  ALL_PERMISSIONS,
  CANONICAL_ROLES,
  PERMISSION_DESCRIPTIONS,
  ROLE_ALIASES,
} from '../src/config/roles.js';

const aliasEntries = Object.entries(ROLE_ALIASES);

async function main() {
  console.log('Seeding SMARTMOVE RBAC roles and permissions (non-destructive)...');

  const permissionIds = new Map();

  for (const key of ALL_PERMISSIONS) {
    const permission = await prisma.permissions.upsert({
      where: { permission_key: key },
      update: { description: PERMISSION_DESCRIPTIONS[key] || null },
      create: {
        permission_key: key,
        description: PERMISSION_DESCRIPTIONS[key] || null,
      },
    });
    permissionIds.set(key, permission.id);
  }

  const roleIds = new Map();
  const roleNames = Object.keys(CANONICAL_ROLES);

  for (const roleName of roleNames) {
    const definition = CANONICAL_ROLES[roleName];
    const role = await prisma.roles.upsert({
      where: { name: roleName },
      update: { description: definition.description },
      create: { name: roleName, description: definition.description },
    });
    roleIds.set(roleName, role.id);
  }

  const aliasRoleNames = new Map(roleNames.map((name) => [name, [name]]));
  for (const [alias, canonical] of aliasEntries) {
    if (!aliasRoleNames.has(canonical)) continue;
    const aliasRole = await prisma.roles.findUnique({ where: { name: alias } });
    if (aliasRole) {
      aliasRoleNames.get(canonical).push(alias);
    }
  }

  for (const roleName of roleNames) {
    const definition = CANONICAL_ROLES[roleName];
    const permissions =
      roleName === 'SUPER_ADMIN' ? ALL_PERMISSIONS : definition.permissions.filter((key) => key !== '*');

    for (const targetRoleName of aliasRoleNames.get(roleName)) {
      const targetRole = await prisma.roles.findUnique({ where: { name: targetRoleName } });
      if (!targetRole) continue;

      for (const permissionKey of permissions) {
        const permissionId = permissionIds.get(permissionKey);
        if (!permissionId) continue;

        await prisma.role_permissions.upsert({
          where: {
            role_id_permission_id: {
              role_id: targetRole.id,
              permission_id: permissionId,
            },
          },
          update: {},
          create: {
            role_id: targetRole.id,
            permission_id: permissionId,
          },
        });
      }
    }
  }

  console.log(`Ensured ${roleNames.length} canonical roles and ${ALL_PERMISSIONS.length} permissions.`);
  console.log('RBAC seed complete.');
}

main()
  .catch((error) => {
    console.error('RBAC seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
