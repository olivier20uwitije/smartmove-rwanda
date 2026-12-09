import { prisma } from '../src/config/database.js';

async function tableExists(table) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    table,
  );
  return Number(rows[0]?.count || 0) > 0;
}

async function columnExists(table, column) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    table,
    column,
  );
  return Number(rows[0]?.count || 0) > 0;
}

async function columnType(table, column) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COLUMN_TYPE AS type FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?`,
    table,
    column,
  );
  return rows[0]?.type || null;
}

async function indexExists(table, index) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    table,
    index,
  );
  return Number(rows[0]?.count || 0) > 0;
}

async function constraintExists(table, constraint) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.TABLE_CONSTRAINTS
     WHERE CONSTRAINT_SCHEMA = DATABASE() AND TABLE_NAME = ? AND CONSTRAINT_NAME = ?`,
    table,
    constraint,
  );
  return Number(rows[0]?.count || 0) > 0;
}

async function addColumnIfMissing(table, column, definition) {
  if (await columnExists(table, column)) {
    console.log(`- ${table}.${column} already exists`);
    return false;
  }
  await prisma.$executeRawUnsafe(
    `ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`,
  );
  console.log(`+ Added ${table}.${column}`);
  return true;
}

async function addIndexIfMissing(table, index, definition) {
  if (await indexExists(table, index)) {
    console.log(`- Index ${table}.${index} already exists`);
    return false;
  }
  await prisma.$executeRawUnsafe(
    `ALTER TABLE \`${table}\` ADD INDEX \`${index}\` ${definition}`,
  );
  console.log(`+ Added index ${table}.${index}`);
  return true;
}

async function addUniqueIndexIfMissing(table, index, definition) {
  if (await indexExists(table, index)) {
    console.log(`- Index ${table}.${index} already exists`);
    return false;
  }
  await prisma.$executeRawUnsafe(
    `ALTER TABLE \`${table}\` ADD UNIQUE INDEX \`${index}\` ${definition}`,
  );
  console.log(`+ Added unique index ${table}.${index}`);
  return true;
}

async function addConstraintIfMissing(table, constraint, definition) {
  if (await constraintExists(table, constraint)) {
    console.log(`- Constraint ${constraint} already exists`);
    return false;
  }
  await prisma.$executeRawUnsafe(
    `ALTER TABLE \`${table}\` ADD CONSTRAINT \`${constraint}\` ${definition}`,
  );
  console.log(`+ Added constraint ${constraint}`);
  return true;
}

async function ensureCompanyPaymentSettingsTable() {
  if (await tableExists('company_payment_settings')) {
    console.log('- company_payment_settings already exists');
    return;
  }

  await prisma.$executeRawUnsafe(`
    CREATE TABLE \`company_payment_settings\` (
      \`id\` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      \`company_id\` BIGINT UNSIGNED NOT NULL,
      \`provider\` VARCHAR(40) NOT NULL,
      \`environment\` VARCHAR(20) NOT NULL DEFAULT 'SANDBOX',
      \`display_name\` VARCHAR(120) NULL,
      \`enabled\` TINYINT(1) NOT NULL DEFAULT 1,
      \`status\` VARCHAR(20) NOT NULL DEFAULT 'PENDING',
      \`config_encrypted\` LONGTEXT NULL,
      \`config_preview\` TEXT NULL,
      \`last_verified_at\` DATETIME NULL,
      \`last_error\` VARCHAR(255) NULL,
      \`created_by\` BIGINT UNSIGNED NULL,
      \`updated_by\` BIGINT UNSIGNED NULL,
      \`created_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      \`updated_at\` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (\`id\`),
      UNIQUE KEY \`uq_cps_company_provider_env\` (\`company_id\`, \`provider\`, \`environment\`),
      KEY \`idx_cps_company_enabled\` (\`company_id\`, \`enabled\`),
      CONSTRAINT \`fk_cps_company\` FOREIGN KEY (\`company_id\`) REFERENCES \`companies\` (\`id\`) ON DELETE CASCADE,
      CONSTRAINT \`fk_cps_created_by\` FOREIGN KEY (\`created_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL,
      CONSTRAINT \`fk_cps_updated_by\` FOREIGN KEY (\`updated_by\`) REFERENCES \`users\` (\`id\`) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci
  `);
  console.log('+ Created company_payment_settings');
}

async function ensurePaymentMethodEnum() {
  const type = await columnType('payments', 'method');
  if (!type) {
    throw new Error('payments.method column was not found');
  }
  if (type.includes('BANK_TRANSFER')) {
    console.log('- payments.method already includes BANK_TRANSFER');
    return;
  }
  await prisma.$executeRawUnsafe(
    "ALTER TABLE `payments` MODIFY COLUMN `method` ENUM('MTN_MOMO','AIRTEL_MONEY','CARD','CASH','BANK_TRANSFER') NOT NULL",
  );
  console.log('+ Extended payments.method with BANK_TRANSFER');
}

async function main() {
  console.log('Running non-destructive payment gateway migration...');

  await ensureCompanyPaymentSettingsTable();
  await ensurePaymentMethodEnum();

  await addColumnIfMissing('payments', 'provider', 'VARCHAR(40) NULL');
  await addColumnIfMissing('payments', 'provider_ref', 'VARCHAR(150) NULL');
  await addColumnIfMissing('payments', 'idempotency_key', 'VARCHAR(150) NULL');
  await addColumnIfMissing('payments', 'initiated_by', 'BIGINT UNSIGNED NULL');
  await addColumnIfMissing('payments', 'failure_reason', 'VARCHAR(255) NULL');
  await addColumnIfMissing(
    'payments',
    'updated_at',
    'DATETIME(0) NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
  );
  await addUniqueIndexIfMissing('payments', 'uq_payments_idempotency', '(`idempotency_key`)');
  await addIndexIfMissing('payments', 'idx_payments_provider', '(`provider`)');

  await addColumnIfMissing(
    'payment_webhook_events',
    'company_payment_setting_id',
    'BIGINT UNSIGNED NULL',
  );
  await addColumnIfMissing('payment_webhook_events', 'payment_id', 'BIGINT UNSIGNED NULL');
  await addColumnIfMissing(
    'payment_webhook_events',
    'signature_valid',
    'TINYINT(1) NOT NULL DEFAULT 0',
  );
  await addColumnIfMissing('payment_webhook_events', 'event_type', 'VARCHAR(80) NULL');
  await addColumnIfMissing('payment_webhook_events', 'processing_error', 'VARCHAR(255) NULL');
  await addIndexIfMissing('payment_webhook_events', 'idx_pwe_payment', '(`payment_id`)');
  await addIndexIfMissing(
    'payment_webhook_events',
    'idx_pwe_company_setting',
    '(`company_payment_setting_id`)',
  );
  await addConstraintIfMissing(
    'payment_webhook_events',
    'fk_pwe_company_setting',
    'FOREIGN KEY (`company_payment_setting_id`) REFERENCES `company_payment_settings` (`id`) ON DELETE SET NULL',
  );
  await addConstraintIfMissing(
    'payment_webhook_events',
    'fk_pwe_payment',
    'FOREIGN KEY (`payment_id`) REFERENCES `payments` (`id`) ON DELETE SET NULL',
  );

  await addColumnIfMissing('otp_verifications', 'attempts', 'INT UNSIGNED NOT NULL DEFAULT 0');
  await addColumnIfMissing(
    'otp_verifications',
    'max_attempts',
    'INT UNSIGNED NOT NULL DEFAULT 5',
  );
  await addColumnIfMissing('otp_verifications', 'delivery_channel', 'VARCHAR(20) NULL');
  await addColumnIfMissing('otp_verifications', 'destination', 'VARCHAR(190) NULL');
  await addColumnIfMissing('otp_verifications', 'requested_ip', 'VARCHAR(64) NULL');
  await addColumnIfMissing('otp_verifications', 'context', 'VARCHAR(120) NULL');
  await addColumnIfMissing('otp_verifications', 'sent_at', 'DATETIME NULL');
  await addColumnIfMissing('otp_verifications', 'last_attempt_at', 'DATETIME NULL');
  await addColumnIfMissing('otp_verifications', 'invalidated_at', 'DATETIME NULL');
  await addIndexIfMissing(
    'otp_verifications',
    'idx_otp_user_purpose_created',
    '(`user_id`, `purpose`, `created_at`)',
  );

  console.log('Payment gateway migration complete. Existing records were preserved.');
}

main()
  .catch((error) => {
    console.error('Payment gateway migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
