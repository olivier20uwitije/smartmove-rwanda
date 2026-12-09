import { prisma } from '../src/config/database.js';

async function columnExists(table, column) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    table,
    column,
  );
  return Number(rows[0]?.count || 0) > 0;
}

async function addColumnIfMissing(table, column, definition) {
  if (await columnExists(table, column)) {
    console.log(`- ${table}.${column} already exists`);
    return;
  }

  await prisma.$executeRawUnsafe(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`+ Added ${table}.${column}`);
}

async function main() {
  console.log('Running non-destructive invitation email migration...');

  await addColumnIfMissing(
    'staff_invitations',
    'invited_name',
    'VARCHAR(160) NULL AFTER `role_id`',
  );
  await addColumnIfMissing(
    'staff_invitations',
    'email_sent_at',
    'DATETIME NULL AFTER `expires_at`',
  );
  await addColumnIfMissing(
    'staff_invitations',
    'email_error',
    'VARCHAR(255) NULL AFTER `email_sent_at`',
  );

  const statusColumn = await prisma.$queryRawUnsafe(
    `SELECT COLUMN_TYPE AS columnType FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'staff_invitations'
       AND COLUMN_NAME = 'status'`,
  );

  const columnType = String(statusColumn[0]?.columnType || '');

  if (!columnType.includes("'EMAIL_SENT'") || !columnType.includes("'EMAIL_FAILED'")) {
    await prisma.$executeRawUnsafe(
      `ALTER TABLE \`staff_invitations\`
       MODIFY \`status\` ENUM('PENDING','EMAIL_SENT','EMAIL_FAILED','ACCEPTED','REVOKED','EXPIRED')
       NOT NULL DEFAULT 'PENDING'`,
    );
    console.log('+ Extended staff_invitations.status with EMAIL_SENT and EMAIL_FAILED');
  } else {
    console.log('- staff_invitations.status already supports email delivery statuses');
  }

  console.log('Invitation email migration complete. Existing invitation rows were preserved.');
}

main()
  .catch((error) => {
    console.error('Invitation email migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
