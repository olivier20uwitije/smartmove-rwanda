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

async function tableExists(table) {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT COUNT(*) AS count FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?`,
    table,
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
  console.log('Running non-destructive branding/media migration...');

  await addColumnIfMissing('companies', 'cover_image_url', 'VARCHAR(500) NULL AFTER `logo_url`');
  await addColumnIfMissing('companies', 'description', 'TEXT NULL');
  await addColumnIfMissing('companies', 'supporting_documents', 'TEXT NULL');

  await addColumnIfMissing('company_registration_applications', 'logo_url', 'VARCHAR(500) NULL');
  await addColumnIfMissing('company_registration_applications', 'cover_image_url', 'VARCHAR(500) NULL');
  await addColumnIfMissing('company_registration_applications', 'supporting_documents', 'TEXT NULL');

  if (!(await tableExists('bus_images'))) {
    await prisma.$executeRawUnsafe(`
      CREATE TABLE bus_images (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        bus_id BIGINT UNSIGNED NOT NULL,
        image_url VARCHAR(500) NOT NULL,
        image_kind VARCHAR(30) NOT NULL DEFAULT 'ADDITIONAL',
        sort_order SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        INDEX idx_bus_images_bus (bus_id),
        CONSTRAINT fk_bus_images_bus FOREIGN KEY (bus_id) REFERENCES buses(id) ON DELETE CASCADE
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('+ Created bus_images table');
  } else {
    console.log('- bus_images table already exists');
  }

  console.log('Branding/media migration complete. Existing records preserved.');
}

main()
  .catch((error) => {
    console.error('Branding/media migration failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
