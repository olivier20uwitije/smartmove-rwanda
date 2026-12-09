import { prisma } from '../src/config/database.js';
import { hashPassword } from '../src/utils/password.js';

async function main() {
  console.log('Checking for an existing SUPER_ADMIN account (non-destructive)...');

  const superAdminRole = await prisma.roles.findUnique({ where: { name: 'SUPER_ADMIN' } });
  if (!superAdminRole) {
    throw new Error('SUPER_ADMIN role is missing. Run `npm run seed:rbac` first.');
  }

  const existing = await prisma.users.findFirst({
    where: { role_id: superAdminRole.id },
    select: { id: true, email: true },
  });

  if (existing) {
    console.log(`SUPER_ADMIN already exists (${existing.email}). No changes made.`);
    return;
  }

  const isProduction = process.env.NODE_ENV === 'production';
  const email = (process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD || '';
  const fullName = process.env.BOOTSTRAP_SUPER_ADMIN_NAME || 'SmartMove Super Administrator';
  const phone = process.env.BOOTSTRAP_SUPER_ADMIN_PHONE || '';

  if (!email || !password || !phone) {
    if (isProduction) {
      throw new Error(
        'Set BOOTSTRAP_SUPER_ADMIN_EMAIL, BOOTSTRAP_SUPER_ADMIN_PASSWORD and BOOTSTRAP_SUPER_ADMIN_PHONE to bootstrap the first SUPER_ADMIN.',
      );
    }
    throw new Error(
      'Provide BOOTSTRAP_SUPER_ADMIN_EMAIL, BOOTSTRAP_SUPER_ADMIN_PASSWORD and BOOTSTRAP_SUPER_ADMIN_PHONE.',
    );
  }

  if (password.length < 12) {
    throw new Error('Bootstrap SUPER_ADMIN password must be at least 12 characters.');
  }

  const user = await prisma.users.create({
    data: {
      role_id: superAdminRole.id,
      full_name: fullName,
      email,
      phone,
      password_hash: await hashPassword(password),
      is_active: true,
      account_status: 'ACTIVE',
      terms_accepted_at: new Date(),
    },
  });

  await prisma.audit_logs.create({
    data: {
      user_id: user.id,
      action: 'SUPER_ADMIN_BOOTSTRAPPED',
      entity_type: 'user',
      entity_id: user.id,
      details: JSON.stringify({ email, bootstrap: true }),
    },
  });

  console.log(`Created initial SUPER_ADMIN account: ${email}`);
}

main()
  .catch((error) => {
    console.error('Super admin bootstrap failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
