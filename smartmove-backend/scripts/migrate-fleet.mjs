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

async function indexExists(table, index) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.STATISTICS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND INDEX_NAME = ?`,
    table,
    index,
  );
  return Number(rows[0]?.count || 0) > 0;
}

async function addColumnIfMissing(table, column, definition) {
  if (await columnExists(table, column)) {
    console.log(`- ${table}.${column} already exists`);
    return false;
  }

  await prisma.$executeRawUnsafe(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  console.log(`+ Added ${table}.${column}`);
  return true;
}

async function addIndexIfMissing(table, index, definition) {
  if (await indexExists(table, index)) {
    console.log(`- Index ${index} already exists`);
    return;
  }

  await prisma.$executeRawUnsafe(`ALTER TABLE \`${table}\` ADD INDEX \`${index}\` ${definition}`);
  console.log(`+ Added index ${index}`);
}

async function main() {
  console.log('Running non-destructive fleet registration migration...');

  const manufacturerAdded = await addColumnIfMissing(
    'buses',
    'manufacturer',
    'VARCHAR(120) NULL',
  );
  const busTypeAdded = await addColumnIfMissing('buses', 'bus_type', 'VARCHAR(80) NULL');
  const yearAdded = await addColumnIfMissing(
    'buses',
    'manufacturing_year',
    'SMALLINT UNSIGNED NULL',
  );
  const descriptionAdded = await addColumnIfMissing('buses', 'description', 'TEXT NULL');
  const photoAdded = await addColumnIfMissing('buses', 'photo_url', 'VARCHAR(500) NULL');
  const documentAdded = await addColumnIfMissing('buses', 'document_url', 'VARCHAR(500) NULL');
  const verifiedAdded = await addColumnIfMissing(
    'buses',
    'is_verified',
    'TINYINT(1) NOT NULL DEFAULT 0',
  );
  const verificationStatusAdded = await addColumnIfMissing(
    'buses',
    'verification_status',
    "ENUM('PENDING','VERIFIED','REJECTED') NOT NULL DEFAULT 'PENDING'",
  );
  const verificationNotesAdded = await addColumnIfMissing(
    'buses',
    'verification_notes',
    'VARCHAR(500) NULL',
  );
  const verifiedByAdded = await addColumnIfMissing(
    'buses',
    'verified_by',
    'BIGINT UNSIGNED NULL',
  );
  const verifiedAtAdded = await addColumnIfMissing('buses', 'verified_at', 'DATETIME NULL');
  const operationalStatusAdded = await addColumnIfMissing(
    'buses',
    'operational_status',
    "ENUM('ACTIVE','INACTIVE','MAINTENANCE') NOT NULL DEFAULT 'ACTIVE'",
  );
  const updatedAtAdded = await addColumnIfMissing(
    'buses',
    'updated_at',
    'TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP',
  );

  if (operationalStatusAdded) {
    await prisma.$executeRawUnsafe(
      "UPDATE buses SET operational_status = CASE WHEN is_active = 1 THEN 'ACTIVE' ELSE 'INACTIVE' END",
    );
    console.log('+ Backfilled operational status from existing active flag');
  }

  if (verifiedAdded || verificationStatusAdded) {
    await prisma.$executeRawUnsafe(
      "UPDATE buses SET is_verified = 1, verification_status = 'VERIFIED', verified_at = COALESCE(verified_at, created_at)",
    );
    console.log('+ Marked existing fleet records as verified');
  }

  if (updatedAtAdded) {
    await prisma.$executeRawUnsafe('UPDATE buses SET updated_at = created_at');
    console.log('+ Backfilled fleet updated timestamps');
  }

  if (manufacturerAdded || busTypeAdded || yearAdded || descriptionAdded || photoAdded || documentAdded || verificationNotesAdded || verifiedByAdded) {
    console.log('- New fleet fields are ready for registration data');
  }

  await addIndexIfMissing(
    'buses',
    'idx_bus_fleet_status',
    '(`company_id`, `is_verified`, `operational_status`)',
  );
  await addIndexIfMissing('buses', 'idx_bus_verification', '(`verification_status`)');

  console.log('Fleet migration complete. Existing bus records were preserved.');
}

main()
  .catch((error) => {
    console.error('Fleet migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
