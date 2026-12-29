// Provision a separate platform account. Never promote an existing fund member.
// --sql prints only the setup query for an operator to run in Neon SQL Editor.
const { existsSync } = require('node:fs');
const { Client, escapeLiteral } = require('pg');
const { isEmail } = require('class-validator');

function setupSql(email) {
  return `BEGIN;
SET LOCAL lock_timeout = '5s';
CREATE EXTENSION IF NOT EXISTS pgcrypto;
LOCK TABLE "user" IN SHARE ROW EXCLUSIVE MODE;

-- login_password is returned only on a successful insert. Save it privately.
WITH credentials AS MATERIALIZED (
  SELECT ${escapeLiteral(email)}::text AS email,
         encode(gen_random_bytes(24), 'hex') AS secret
)
INSERT INTO "user" (name, email, password, role, "monthlyAmount", "isVerified", "isApproved")
SELECT 'System Admin', c.email, crypt(c.secret, gen_salt('bf', 12)), 'super_admin', 0, true, true
FROM credentials c
WHERE NOT EXISTS (
  SELECT 1 FROM "user" WHERE lower(email) = c.email OR role = 'super_admin'
)
RETURNING id, email, role, (SELECT secret FROM credentials) AS login_password;

COMMIT;`;
}

async function create(email, option) {
  const address = email?.trim().toLowerCase();
  if (!address || !isEmail(address) || (option && option !== '--sql')) {
    throw new Error('Usage: npm run super-admin -- new-admin@example.com [--sql]');
  }
  const sql = setupSql(address);
  if (option === '--sql') {
    console.log(sql);
    return;
  }
  if (!process.stdout.isTTY) {
    throw new Error('Use a private terminal or --sql to avoid logging the password.');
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
    const results = await client.query(sql);
    const account = results.find((r) => r.command === 'INSERT')?.rows[0];
    if (!account) throw new Error('Email in use or a super admin already exists. No account changed.');
    console.log('Created separate super admin %s. Save this password privately.', account.email);
    console.log(account.login_password);
  } finally {
    await client.end();
  }
}

create(process.argv[2], process.argv[3]).catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
