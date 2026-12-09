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
  console.log('Running non-destructive Phase 2 authentication migration...');

  await addColumnIfMissing(
    'users',
    'account_status',
    "ENUM('PENDING','ACTIVE','SUSPENDED','REJECTED') NOT NULL DEFAULT 'ACTIVE' AFTER `is_active`",
  );
  await addColumnIfMissing(
    'users',
    'terms_accepted_at',
    'DATETIME NULL AFTER `account_status`',
  );
  await addColumnIfMissing('users', 'last_login_at', 'DATETIME NULL AFTER `terms_accepted_at`');

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS company_registration_applications (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      owner_user_id BIGINT UNSIGNED NOT NULL,
      company_name VARCHAR(160) NOT NULL,
      registration_number VARCHAR(100) NOT NULL,
      company_email VARCHAR(190) NULL,
      company_phone VARCHAR(30) NULL,
      company_address VARCHAR(255) NULL,
      company_description TEXT NULL,
      supporting_information TEXT NULL,
      status ENUM('PENDING','APPROVED','REJECTED') NOT NULL DEFAULT 'PENDING',
      reviewed_by BIGINT UNSIGNED NULL,
      reviewed_at DATETIME NULL,
      review_notes VARCHAR(500) NULL,
      approved_company_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_cra_owner (owner_user_id),
      KEY idx_cra_status (status, created_at),
      KEY idx_cra_reg_number (registration_number),
      KEY idx_cra_company (approved_company_id),
      KEY idx_cra_reviewer (reviewed_by),
      CONSTRAINT fk_cra_owner FOREIGN KEY (owner_user_id) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT fk_cra_reviewer FOREIGN KEY (reviewed_by) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT fk_cra_company FOREIGN KEY (approved_company_id) REFERENCES companies (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
  console.log('Ensured table company_registration_applications');

  await prisma.$executeRawUnsafe(`
    CREATE TABLE IF NOT EXISTS staff_invitations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NULL,
      role_id BIGINT UNSIGNED NOT NULL,
      invited_name VARCHAR(160) NULL,
      invited_email VARCHAR(190) NOT NULL,
      invited_by BIGINT UNSIGNED NOT NULL,
      token_hash CHAR(64) NOT NULL,
      status ENUM('PENDING','EMAIL_SENT','EMAIL_FAILED','ACCEPTED','REVOKED','EXPIRED') NOT NULL DEFAULT 'PENDING',
      expires_at DATETIME NOT NULL,
      email_sent_at DATETIME NULL,
      email_error VARCHAR(255) NULL,
      accepted_at DATETIME NULL,
      accepted_user_id BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY token_hash (token_hash),
      KEY idx_invitation_email (invited_email, status),
      KEY idx_invitation_company (company_id, status),
      KEY idx_invitation_inviter (invited_by),
      KEY idx_invitation_expiry (expires_at),
      CONSTRAINT fk_invitation_company FOREIGN KEY (company_id) REFERENCES companies (id) ON DELETE CASCADE,
      CONSTRAINT fk_invitation_role FOREIGN KEY (role_id) REFERENCES roles (id) ON DELETE RESTRICT,
      CONSTRAINT fk_invitation_inviter FOREIGN KEY (invited_by) REFERENCES users (id) ON DELETE RESTRICT,
      CONSTRAINT fk_invitation_user FOREIGN KEY (accepted_user_id) REFERENCES users (id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
  console.log('Ensured table staff_invitations');

  console.log('Phase 2 migration complete. No existing data was modified or deleted.');
}

main()
  .catch((error) => {
    console.error('Phase 2 migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
