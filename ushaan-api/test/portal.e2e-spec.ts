import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import request from 'supertest';
import { App } from 'supertest/types';
import { randomUUID } from 'node:crypto';

// Explicit opt-in and a fresh database prevent tests from touching the app's .env database.
const integration = process.env.TEST_DB_PORT ? describe : describe.skip;
integration('portal on isolated PostgreSQL', () => {
  const database = 'ushaan_test_' + randomUUID().replaceAll('-', '');
  let app: INestApplication<App>;
  let server: App;
  let db: DataSource;
  let admin: string;
  let accountant: string;
  let member: string;
  let userId: number;
  const now = new Date();
  const period = { month: now.getMonth() + 1, year: now.getFullYear() };
  const credentials = (name: string) => ({
    email: name + '@example.com',
    password: 'test1234',
  });

  async function login(name: string) {
    const response = await request(server)
      .post('/auth/login')
      .send(credentials(name))
      .expect(201);
    return 'Bearer ' + (response.body as { token: string }).token;
  }

  beforeAll(async () => {
    const connection = {
      host: '127.0.0.1',
      port: Number(process.env.TEST_DB_PORT),
      username: process.env.TEST_DB_USER || 'postgres',
      password: process.env.TEST_DB_PASSWORD || '',
    };
    db = await new DataSource({
      type: 'postgres',
      ...connection,
      database: 'postgres',
    }).initialize();
    await db.query('CREATE DATABASE "' + database + '"');
    Object.assign(process.env, {
      DB_HOST: connection.host,
      DB_PORT: connection.port,
      DB_USERNAME: connection.username,
      DB_PASSWORD: connection.password,
      DB_NAME: database,
      DB_SYNCHRONIZE: 'true',
      JWT_SECRET: randomUUID(),
    });
    const { AppModule } =
      jest.requireActual<typeof import('../src/app.module')>(
        '../src/app.module',
      );
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication<App>();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    server = app.getHttpServer();
    const register = async (name: string) => {
      const response = await request(server)
        .post('/auth/register')
        .send({ name, ...credentials(name) })
        .expect(201);
      return (response.body as { data: { id: number } }).data.id;
    };
    await register('admin');
    admin = await login('admin');
    const staff = await register('accountant');
    await request(server)
      .patch('/users/' + staff)
      .set('Authorization', admin)
      .send({ role: 'accountant', isApproved: true })
      .expect(200);
    accountant = await login('accountant');
    userId = await register('member');
    await request(server)
      .post('/auth/login')
      .send(credentials('member'))
      .expect(401);
    await request(server)
      .patch('/users/' + userId)
      .set('Authorization', admin)
      .send({ isApproved: true })
      .expect(200);
    member = await login('member');
  }, 30000);

  afterAll(async () => {
    await app?.close();
    if (db?.isInitialized) {
      await db.query('DROP DATABASE IF EXISTS "' + database + '"');
      await db.destroy();
    }
  });

  it('protects staff routes and returns only the fields requested by the directory and profile', async () => {
    await request(server).get('/users').expect(401);
    await request(server)
      .get('/payments/pending')
      .set('Authorization', member)
      .expect(403);
    const directory = await request(server)
      .get('/users?view=directory')
      .set('Authorization', member)
      .expect(200);
    expect(directory.body).toHaveLength(3);
    expect(directory.text).not.toMatch(/"password"|"otp"|"nid"|"dueAmount"/);
    const shares = await request(server)
      .get('/users?view=shares')
      .set('Authorization', member)
      .expect(200);
    expect(shares.body).toEqual(
      Array(3).fill({ isApproved: true, monthlyAmount: 200 }),
    );
  });

  it('preserves dues, pending payments, fines, approval and reversal across listings and sheets', async () => {
    const get = (path: string) =>
      request(server).get(path).set('Authorization', member).expect(200);
    const fine = await request(server)
      .post('/fines')
      .set('Authorization', admin)
      .send({ userId, amount: 25, reason: 'test' })
      .expect(201);
    const body = {
      ...period,
      paymentMethod: 'bkash',
      transactionNumber: 'test',
      fineIds: [(fine.body as { id: number }).id],
    };
    const initial = await get('/payments/my/next-unpaid');
    expect(initial.body).toEqual(period);
    const submission = await request(server)
      .post('/payments')
      .set('Authorization', member)
      .send(body)
      .expect(201);
    const payment = (submission.body as { data: { id: number } }).data;
    await request(server)
      .post('/payments')
      .set('Authorization', member)
      .send(body)
      .expect(400);
    expect((await get('/payments/my/dues')).body).toMatchObject({ count: 0 });
    const pending = await request(server)
      .get('/payments/pending')
      .set('Authorization', accountant)
      .expect(200);
    expect(pending.text).not.toMatch(/"password"|"otp"/);
    const change = (status: string) =>
      request(server)
        .patch('/payments/' + payment.id + '/status')
        .set('Authorization', accountant)
        .send({ status })
        .expect(200);
    await change('approved');
    expect((await get('/payments/my/total-paid')).body).toMatchObject({
      grandTotal: 225,
    });
    expect((await get('/fines/my/pending')).body).toHaveLength(0);
    const sheet = await get(
      `/sheets/by-month?month=${period.month}&year=${period.year}`,
    );
    expect(sheet.body).toMatchObject({
      data: {
        totalMemberIncome: '200.00',
        totalFineIncome: '25.00',
        cashInHand: '225.00',
      },
    });
    expect((await get('/sheets/overall-status')).body).toMatchObject({
      data: { totalAsset: '225.00' },
    });
    await change('pending');
    expect((await get('/fines/my/pending')).body).toHaveLength(1);
    expect((await get('/sheets/overall-status')).body).toMatchObject({
      data: { totalAsset: '0.00' },
    });
    await change('rejected');
    expect((await get('/payments/my/dues')).body).toMatchObject({ count: 1 });
  });

  it('tracks outstanding capital on active and completed projects and preserves the full project route', async () => {
    const create = await request(server)
      .post('/projects')
      .set('Authorization', admin)
      .send({ name: 'test project', openingInvested: 300 })
      .expect(201);
    const id = (create.body as { data: { id: number } }).data.id;
    for (const [type, amount] of [
      ['expense', 100],
      ['profit', 50],
      ['capital_return', 200],
    ]) {
      await request(server)
        .post('/projects/' + id + '/transactions')
        .set('Authorization', admin)
        .send({
          type,
          amount,
          date: new Date(period.year, period.month - 1, 15).toISOString(),
        })
        .expect(201);
    }
    const get = (path: string) =>
      request(server).get(path).set('Authorization', member).expect(200);
    const summary = await get('/projects?view=summary');
    const full = await get('/projects');
    expect(summary.text).not.toContain('"transactions"');
    expect(full.text).toContain('"transactions"');
    expect(summary.body).toMatchObject({
      data: [{ summary: { stillOutside: 200, totalProfit: 50 } }],
    });
    const totals = async () =>
      (await get('/sheets/overall-status')).body as {
        data: Record<string, string>;
      };
    const before = (await totals()).data;
    await request(server)
      .patch('/projects/' + id)
      .set('Authorization', admin)
      .send({ status: 'completed' })
      .expect(200);
    const after = (await totals()).data;
    expect(Number(before.totalAsset) - Number(after.totalAsset)).toBe(200);
    expect(Number(before.totalProfit) - Number(after.totalProfit)).toBe(200);
    expect(after.totalInvested).toBe('200.00');
    await request(server)
      .delete('/projects/' + id)
      .set('Authorization', admin)
      .expect(200);
  });

  it('reconciles manual payments, salary and general expenses with the ledger', async () => {
    const get = (path: string) =>
      request(server).get(path).set('Authorization', accountant).expect(200);
    const post = (path: string, data: object) =>
      request(server)
        .post(path)
        .set('Authorization', accountant)
        .send(data)
        .expect(201);
    const bills = await get('/payments/bills/' + userId);
    expect(bills.body).toMatchObject({ dues: [{ ...period, amount: 200 }] });
    await post('/payments/manual', {
      userId,
      paymentMethod: 'cash',
      months: [period],
    });
    const updated = await get('/payments/bills/' + userId);
    expect(updated.body).toMatchObject({ dues: [] });
    expect((updated.body as { advances: unknown[] }).advances).toHaveLength(12);
    const review = await get('/payments?view=review');
    expect(review.body).toMatchObject({
      data: [
        { status: 'approved', user: { name: 'member', monthlyAmount: 200 } },
      ],
    });
    expect(review.text).not.toMatch(/"email"|"nid"|"password"/);
    const salary = { userId, role: 'member', amount: 20, ...period };
    await post('/salaries', salary);
    await request(server)
      .post('/salaries')
      .set('Authorization', accountant)
      .send(salary)
      .expect(400);
    await post('/expenses', {
      title: 'Meeting',
      amount: 12.5,
      date: new Date(period.year, period.month - 1, 15).toISOString(),
    });
    const totals = await get('/sheets/overall-status');
    expect(totals.body).toMatchObject({
      data: { cashInHand: '167.50', totalAsset: '167.50' },
    });
    const ledger = await get(
      `/reports/ledger?startDate=${period.year - 1}-01-01&endDate=${period.year + 1}-12-31`,
    );
    expect(ledger.body).toMatchObject({
      totalIncome: 200,
      totalExpense: 32.5,
      closingBalance: 167.5,
    });
  });

  it('keeps query counts bounded when listing 100 members and their monthly sheet', async () => {
    const source = app.get(DataSource);
    const get = (path: string) =>
      request(server).get(path).set('Authorization', accountant).expect(200);
    const sheets = await get('/sheets');
    const sheetId = (sheets.body as { data: { id: number }[] }).data[0].id;
    await source.query(`
      INSERT INTO "user" (name, email, password, "isApproved", "isVerified")
      SELECT 'Test ' || i, i || '@batch.example.com', 'unused', true, true
      FROM generate_series(1, 97) AS i
    `);
    const log = jest.spyOn(source.logger, 'logQuery');
    try {
      expect((await get('/users')).body).toHaveLength(100);
      expect(log.mock.calls.length).toBeLessThanOrEqual(4);
      log.mockClear();
      const sheet = await get('/sheets/' + sheetId);
      const { data } = sheet.body as { data: { memberPayments: unknown[] } };
      expect(data.memberPayments).toHaveLength(100);
      expect(log.mock.calls.length).toBeLessThanOrEqual(9);
    } finally {
      log.mockRestore();
      await source.query(
        `DELETE FROM "user" WHERE email LIKE '%@batch.example.com'`,
      );
    }
  });
});
