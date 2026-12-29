// Run from the API directory with the same environment as the server.
// This command never starts Nest, synchronizes unrelated tables or runs scheduled jobs.
const { existsSync } = require('node:fs');
const { Client } = require('pg');

async function promote(email) {
  if (!email || !email.includes('@')) {
    throw new Error('Usage: npm run super-admin -- owner@example.com');
  }
  if (existsSync('.env')) process.loadEnvFile('.env');
  const { DB_HOST, DB_PORT, DB_USERNAME, DB_PASSWORD, DB_NAME } = process.env;
  if (!DB_HOST || !DB_NAME || !DB_USERNAME)
    throw new Error('Missing database configuration');
  const client = new Client({
    host: DB_HOST,
    port: Number(DB_PORT) || 5432,
    database: DB_NAME,
    user: DB_USERNAME,
    password: DB_PASSWORD,
    ssl: !['localhost', '127.0.0.1'].includes(DB_HOST),
  });
  await client.connect();
  try {
    await client.query('BEGIN');
    await client.query('LOCK TABLE "user" IN SHARE ROW EXCLUSIVE MODE');
    const {
      rows: [account],
    } = await client.query(
      'SELECT id, role FROM "user" WHERE email = $1 AND "isApproved" AND "isVerified" AND NOT "isSuspended"',
      [email.trim().toLowerCase()],
    );
    if (!account)
      throw new Error('No approved, verified account with this email');
    const { rowCount } = await client.query(
      'SELECT id FROM "user" WHERE role = \'super_admin\'',
    );
    if (rowCount && account.role !== 'super_admin')
      throw new Error('A super admin already exists');
    if (account.role !== 'super_admin')
      await client.query(
        'UPDATE "user" SET role = $1, "sessionVersion" = "sessionVersion" + 1 WHERE id = $2',
        ['super_admin', account.id],
      );
    await client.query('COMMIT');
    console.log('Super admin enabled for user %d. Sign in again.', account.id);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    await client.end();
  }
}

promote(process.argv[2]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
