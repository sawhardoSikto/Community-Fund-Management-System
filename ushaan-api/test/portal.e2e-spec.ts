import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DataSource } from 'typeorm';
import { ElectionsService } from '../src/elections/elections.service';
import { ElectionVoter } from '../src/elections/entities/election.entity';
import { Notification } from '../src/notifications/entities/notification.entity';
import { NotificationsService } from '../src/notifications/notifications.service';
import { UsersService } from '../src/users/users.service';
import request from 'supertest';
import { App } from 'supertest/types';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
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
  let staff: number;
  let member: string;
  let userId: number;
  const now = new Date();
  const period = { month: now.getMonth() + 1, year: now.getFullYear() };
  const sheetPath = `/sheets/by-month?month=${period.month}&year=${period.year}`;
  const credentials = (name: string) => ({
    email: name + '@example.com',
    password: 'test1234',
  });

  const register = async (name: string) => {
    const response = await request(server)
      .post('/auth/register')
      .send({ name, ...credentials(name) })
      .expect(201);
    return (response.body as { data: { id: number } }).data.id;
  };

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
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    // Share one loopback port across requests, including concurrent votes.
    await app.listen(0, '127.0.0.1');
    server = app.getHttpServer();
    await register('admin');
    admin = await login('admin');
    staff = await register('accountant');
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

  it('checks database readiness without a token, and distinguishes invalid credentials', async () => {
    await request(server)
      .get('/health')
      .expect(200, { status: 'ok' })
      .expect('Cache-Control', 'no-store');
    await request(server)
      .post('/auth/login')
      .send({ ...credentials('member'), password: 'wrong' })
      .expect(401)
      .expect(({ body }: { body: { message: string } }) => {
        expect(body.message).toBe('Invalid email or password');
      });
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
      Array(3).fill({ isApproved: true, shareCount: 1 }),
    );
  });

  async function sheetMember(id: number) {
    const sheet = await request(server)
      .get(sheetPath)
      .set('Authorization', member)
      .expect(200);
    type Row = { id: number; fineDueAmount: number; displayAmount: string };
    const { data } = sheet.body as { data: { memberPayments: Row[] } };
    return data.memberPayments.find((row) => row.id === id);
  }

  it('includes the same outstanding fines as the sheet for an approved member without OTP verification', async () => {
    const users = app.get(UsersService);
    const legacy = await users.create({
      name: 'Legacy member',
      email: 'legacy@example.com',
      password: 'unused',
      isApproved: true,
      isVerified: false,
      shareCount: 2,
    });
    try {
      await request(server)
        .post('/fines')
        .set('Authorization', admin)
        .send({ userId: legacy.id, amount: 30, reason: 'test' })
        .expect(201);
      const row = await sheetMember(legacy.id);
      expect(row?.fineDueAmount).toBe(30);
      expect(row?.displayAmount).toContain('বকেয়া জরিমানা: 30 ৳');
      const dues = await request(server)
        .get('/users?view=dues')
        .set('Authorization', member)
        .expect(200);
      expect(dues.body).toContainEqual(
        expect.objectContaining({
          id: legacy.id,
          monthlyDueAmount: 400,
          fineDueAmount: 30,
          dueAmount: 430,
        }),
      );
    } finally {
      await app
        .get(DataSource)
        .query('DELETE FROM "user" WHERE id = $1', [legacy.id]);
    }
  });

  it('preserves dues, pending payments, fines, approval and reversal across listings and sheets', async () => {
    const get = (path: string) =>
      request(server).get(path).set('Authorization', member).expect(200);
    const addFine = async (amount: number) => {
      const fine = await request(server)
        .post('/fines')
        .set('Authorization', admin)
        .send({ userId, amount, reason: 'test' })
        .expect(201);
      return (fine.body as { id: number }).id;
    };
    const includedFine = await addFine(25);
    const outstandingFine = await addFine(12.58);
    const dues = await get('/users?view=dues');
    expect(dues.body).toContainEqual({
      id: userId,
      name: 'member',
      isApproved: true,
      monthlyDueAmount: 200,
      fineDueAmount: 37.58,
      dueAmount: 237.58,
    });
    expect(dues.body).toContainEqual(
      expect.objectContaining({ id: staff, fineDueAmount: 0, dueAmount: 200 }),
    );
    const body = {
      ...period,
      paymentMethod: 'bkash',
      transactionNumber: 'test',
      fineIds: [includedFine],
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
    expect((await get('/payments/my/dues')).body).toMatchObject({
      count: 0,
      current: { ...period, status: 'pending' },
      fines: [{ id: outstandingFine }],
    });
    await request(server)
      .post('/payments')
      .set('Authorization', member)
      .send({ ...body, type: 'fine' })
      .expect(400);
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
    await request(server)
      .delete('/fines/' + includedFine)
      .set('Authorization', admin)
      .expect(400);
    expect((await get('/payments/my/dues')).body).toMatchObject({
      count: 0,
      current: { ...period, status: 'approved' },
      fines: [{ id: outstandingFine }],
    });
    expect((await get('/payments/my/total-paid')).body).toMatchObject({
      grandTotal: 225,
    });
    expect((await get('/users?view=dues')).body).toContainEqual(
      expect.objectContaining({
        id: userId,
        monthlyDueAmount: 0,
        fineDueAmount: 12.58,
        dueAmount: 12.58,
      }),
    );
    const row = await sheetMember(userId);
    expect(row?.fineDueAmount).toBe(12.58);
    expect(row?.displayAmount).toContain('জরিমানা: 25 ৳');
    expect(row?.displayAmount).toContain('বকেয়া জরিমানা: 12.58 ৳');
    await request(server)
      .delete('/fines/' + outstandingFine)
      .set('Authorization', admin)
      .expect(200);
    expect((await get('/fines/my/pending')).body).toHaveLength(0);
    expect((await get('/users?view=dues')).body).not.toContainEqual(
      expect.objectContaining({ id: userId }),
    );
    const sheet = await get(sheetPath);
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
    expect((await get('/payments/my/dues')).body).toMatchObject({
      count: 1,
      current: { ...period, status: 'due' },
      fines: [{ id: includedFine }],
    });
    expect((await get('/users')).body).toContainEqual(
      expect.objectContaining({ id: userId, dueAmount: 225 }),
    );
  });

  it('only removes submitted bills from the dashboard and keeps them in personal history', async () => {
    const get = (path: string) =>
      request(server).get(path).set('Authorization', accountant).expect(200);
    const dues = async () => (await get('/payments/my/dues')).body as unknown;
    const added = await request(server)
      .post('/fines')
      .set('Authorization', admin)
      .send({ userId: staff, amount: 25, reason: 'Separate payment' })
      .expect(201);
    const { id } = added.body as { id: number };
    const submit = (type: string, ids: number[], status = 201) =>
      request(server)
        .post('/payments')
        .set('Authorization', accountant)
        .send({ ...period, type, paymentMethod: 'cash', fineIds: ids })
        .expect(status);

    const monthly = await submit('monthly', []);
    expect(await dues()).toMatchObject({
      count: 0,
      fines: [{ id }],
    });
    await submit('fine', [], 400);
    const fine = await submit('fine', [id]);
    expect(fine.body).toMatchObject({
      totalAmount: 25,
      data: { status: 'pending', coveredMonths: null },
    });
    expect(await dues()).toMatchObject({ count: 0, fines: [] });
    const history = (await get('/payments/my')).body as { data: unknown[] };
    for (const type of ['monthly', 'fine']) {
      expect(history.data).toContainEqual(
        expect.objectContaining({ type, status: 'pending' }),
      );
    }
    const reject = async (response: { body: unknown }) => {
      const { data } = response.body as { data: { id: number } };
      await request(server)
        .patch('/payments/' + data.id + '/status')
        .set('Authorization', accountant)
        .send({ status: 'rejected' })
        .expect(200);
    };
    await reject(monthly);
    expect(await dues()).toMatchObject({ count: 1, fines: [] });
    await reject(fine);
    expect(await dues()).toMatchObject({
      count: 1,
      fines: [{ id }],
    });
    await request(server)
      .delete('/fines/' + id)
      .set('Authorization', admin)
      .expect(200);
  });

  it('rolls back approval and refuses a manual payment if a selected fine disappears', async () => {
    const addFine = async () => {
      const response = await request(server)
        .post('/fines')
        .set('Authorization', admin)
        .send({ userId: staff, amount: 15, reason: 'Rollback test' })
        .expect(201);
      return (response.body as { id: number }).id;
    };
    const removeFine = (id: number) =>
      request(server)
        .delete('/fines/' + id)
        .set('Authorization', admin)
        .expect(200);
    const get = (path: string) =>
      request(server).get(path).set('Authorization', accountant).expect(200);

    const remaining = await addFine();
    const removed = await addFine();
    const bills = { paymentMethod: 'cash', fineIds: [remaining, removed] };
    const submitted = await request(server)
      .post('/payments')
      .set('Authorization', accountant)
      .send({ ...period, ...bills, type: 'fine' })
      .expect(201);
    const { id } = (submitted.body as { data: { id: number } }).data;
    await removeFine(removed);
    const history = await get('/payments/my');

    await request(server)
      .patch('/payments/' + id + '/status')
      .set('Authorization', accountant)
      .send({ status: 'approved' })
      .expect(400);
    await request(server)
      .post('/payments/manual')
      .set('Authorization', accountant)
      .send({ userId: staff, ...bills })
      .expect(400);
    expect((await get('/payments/my')).body).toEqual(history.body);
    expect((await get('/fines/my/pending')).body).toMatchObject([
      { id: remaining, paymentId: null },
    ]);
    await request(server)
      .patch('/payments/' + id + '/status')
      .set('Authorization', accountant)
      .send({ status: 'rejected' })
      .expect(200);
    await removeFine(remaining);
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
    // Previous releases stored salaries separately. Verify that existing
    // entries still reconcile and that all new expenses use the chart.
    await app
      .get(DataSource)
      .query(
        'INSERT INTO salary ("userId", role, amount, month, year, "capturedInMonth", "capturedInYear") VALUES ($1, $2, 20, $3, $4, $3, $4)',
        [userId, 'member', period.month, period.year],
      );
    await request(server)
      .post('/salaries')
      .set('Authorization', accountant)
      .send({ userId, role: 'member', amount: 20, ...period })
      .expect(404);
    expect((await get('/expenses/bills')).body).toContainEqual(
      expect.objectContaining({
        category: 'Salary',
        amount: '20.00',
        historical: true,
      }),
    );
    const head = await post('/account-heads', {
      type: 'expense',
      name: 'Meeting',
    });
    await post('/expenses', {
      headId: (head.body as { id: number }).id,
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
      // Compare the business queries separately from the shared session check.
      await get('/auth/current-user');
      const authQueries = log.mock.calls.length;
      expect(authQueries).toBe(1);
      log.mockClear();
      expect((await get('/users')).body).toHaveLength(100);
      expect(log.mock.calls.length).toBeLessThanOrEqual(authQueries + 4);
      log.mockClear();
      const sheet = await get('/sheets/' + sheetId);
      const { data } = sheet.body as { data: { memberPayments: unknown[] } };
      expect(data.memberPayments).toHaveLength(100);
      expect(log.mock.calls.length).toBeLessThanOrEqual(authQueries + 9);
    } finally {
      log.mockRestore();
      await source.query(
        `DELETE FROM "user" WHERE email LIKE '%@batch.example.com'`,
      );
    }
  });

  it('allows an accountant to record their own payment manually', async () => {
    await request(server)
      .post('/payments/manual')
      .set('Authorization', accountant)
      .send({ userId: staff, paymentMethod: 'cash', months: [period] })
      .expect(201);
    const paid = await request(server)
      .get('/payments/my/total-paid')
      .set('Authorization', accountant)
      .expect(200);
    expect(paid.body).toMatchObject({ grandTotal: 200 });
  });

  describe('super admin', () => {
    let root: string;
    let path: string;
    const owner = {
      ...credentials('owner'),
      name: 'Owner',
      phone: '01234',
      nid: '56789',
    };
    let ownerId: number;
    beforeAll(async () => {
      const runner = app.get(DataSource).createQueryRunner();
      type Result = {
        command: string;
        rows: { id: number; login_password: string }[];
      };
      const connection = (await runner.connect()) as {
        query: (sql: string) => Promise<Result[]>;
      };
      const provision = async (email: string) => {
        const sql = execFileSync(
          process.execPath,
          ['scripts/super-admin.cjs', email, '--sql'],
          { encoding: 'utf8' },
        );
        const results = await connection.query(sql);
        return results.find((r) => r.command === 'INSERT')!.rows;
      };
      try {
        expect(await provision(credentials('member').email)).toHaveLength(0);
        const [account] = await provision(owner.email);
        ownerId = account.id;
        path = '/users/' + ownerId;
        expect(await provision(owner.email)).toHaveLength(0);
        expect(await provision('second@example.com')).toHaveLength(0);
        const loginResult = await request(server)
          .post('/auth/login')
          .send({ email: owner.email, password: account.login_password })
          .expect(201);
        root = 'Bearer ' + (loginResult.body as { token: string }).token;
      } finally {
        await runner.release();
      }
    }, 20000);

    it('keeps the separate operator out of fund lists, shares, reminders and monthly sheets', async () => {
      const get = (url: string, token = member) =>
        request(server).get(url).set('Authorization', token).expect(200);
      for (const token of [member, admin, accountant, root]) {
        for (const url of [
          '/users',
          '/users?view=directory',
          '/users?view=shares',
        ]) {
          const list = await get(url, token);
          expect(list.body).toHaveLength(3);
          expect(list.text).not.toContain(owner.email);
          expect(list.text).not.toContain('super_admin');
        }
      }
      const users = app.get(UsersService);
      expect(await users.findRecipients()).toHaveLength(3);
      expect(await users.findUnpaidMembers([])).toHaveLength(3);
      expect((await get('/auth/me')).body).toMatchObject({
        data: { id: userId, role: 'member', monthlyAmount: 200 },
      });
      const dues = await get('/users?view=dues');
      expect(dues.body).not.toContainEqual(
        expect.objectContaining({ id: ownerId }),
      );
      await request(server).get(path).set('Authorization', admin).expect(404);
      const sheets = await get('/sheets');
      const sheetId = (sheets.body as { data: { id: number }[] }).data[0].id;
      const sheet = await get('/sheets/' + sheetId);
      const { data } = sheet.body as { data: { memberPayments: unknown[] } };
      expect(data.memberPayments).toHaveLength(3);
      expect(data.memberPayments).not.toContainEqual(
        expect.objectContaining({ id: ownerId }),
      );
      expect((await get('/auth/current-user', root)).body).toMatchObject({
        role: 'super_admin',
      });
    });

    it('rejects bills, payments, opening balances, fines and salaries for the platform account', async () => {
      await request(server)
        .get('/payments/bills/' + ownerId)
        .set('Authorization', admin)
        .expect(404);
      const post = (route: string, token: string, data: object) =>
        request(server)
          .post(route)
          .set('Authorization', token)
          .send(data)
          .expect(404);
      await post('/payments/manual', accountant, {
        userId: ownerId,
        paymentMethod: 'cash',
        months: [period],
      });
      await post('/payments/opening-balance', accountant, {
        userId: ownerId,
        totalPaid: 100,
        upToMonth: period.month,
        upToYear: period.year,
      });
      await post('/salaries', accountant, {
        userId: ownerId,
        role: 'member',
        amount: 20,
        ...period,
      });
      await post('/fines', admin, {
        userId: ownerId,
        amount: 25,
        reason: 'late',
      });
      await post('/payments', root, {
        ...period,
        paymentMethod: 'bkash',
        transactionNumber: 'test',
      });
    });

    it('protects promotion, demotion, deletion and recovery', async () => {
      await request(server)
        .post('/auth/register')
        .send({ ...owner, email: 'another@example.com', role: 'super_admin' })
        .expect(400);
      await request(server)
        .patch('/users/' + staff)
        .set('Authorization', admin)
        .send({ role: 'super_admin' })
        .expect(400);
      await request(server)
        .patch('/users/' + staff)
        .set('Authorization', admin)
        .send({ password: 'unused' })
        .expect(400);
      await request(server)
        .patch(path)
        .set('Authorization', admin)
        .send({ role: 'member' })
        .expect(403);
      await request(server)
        .delete(path)
        .set('Authorization', admin)
        .expect(403);
      await request(server).delete(path).set('Authorization', root).expect(403);
      await request(server)
        .post('/auth/forgot-password')
        .send({
          email: owner.email,
          phone: owner.phone,
          nid: owner.nid,
          newPassword: 'another-password',
        })
        .expect(400);
      const profile = await request(server)
        .get('/auth/me')
        .set('Authorization', root)
        .expect(200);
      expect(profile.body).toMatchObject({
        data: { role: 'super_admin', email: owner.email, monthlyAmount: 0 },
      });
    });

    it('grants notice, project and fine permissions without exposing identity numbers', async () => {
      const created = await request(server)
        .post('/notices')
        .set('Authorization', root)
        .send({ title: 'Test', content: 'Test notice' })
        .expect(201);
      const noticeId = (created.body as { data: { id: number } }).data.id;
      for (const route of ['/notices', '/notices/' + noticeId, '/users']) {
        const data = await request(server)
          .get(route)
          .set('Authorization', member)
          .expect(200);
        expect(data.text).not.toMatch(/"nid"|super_admin|authorId/);
        expect(data.text).not.toContain(owner.email);
        if (route === '/notices/' + noticeId) {
          expect(data.body).toMatchObject({
            data: { author: { name: 'সিস্টেম অ্যাডমিন' } },
          });
        }
      }
      const head = await request(server)
        .post('/account-heads')
        .set('Authorization', root)
        .send({ name: 'Office', type: 'expense' })
        .expect(201);
      await request(server)
        .post('/expenses')
        .set('Authorization', root)
        .send({
          headId: (head.body as { id: number }).id,
          title: 'System expense',
          amount: 10,
          date: new Date().toISOString(),
        })
        .expect(201);
      const expenses = await request(server)
        .get('/expenses')
        .set('Authorization', member)
        .expect(200);
      expect(expenses.text).not.toMatch(/addedBy|super_admin/);
      expect(expenses.text).not.toContain(owner.email);
      expect(expenses.body).toContainEqual(
        expect.objectContaining({
          title: 'System expense',
          user: { name: 'সিস্টেম অ্যাডমিন' },
        }),
      );
      await request(server)
        .post('/projects')
        .set('Authorization', root)
        .send({ name: 'new' })
        .expect(201);
      await request(server)
        .post('/fines')
        .set('Authorization', root)
        .send({ userId, amount: 25, reason: 'late' })
        .expect(201);
    });

    it('revokes tokens on role changes even if the role is later restored', async () => {
      await request(server)
        .patch('/users/' + staff)
        .set('Authorization', root)
        .send({ role: 'member' })
        .expect(200);
      await request(server)
        .get('/payments/pending')
        .set('Authorization', accountant)
        .expect(401);
      await request(server)
        .get('/payments/pending')
        .set('Authorization', await login('accountant'))
        .expect(403);
      await request(server)
        .patch('/users/' + staff)
        .set('Authorization', root)
        .send({ role: 'accountant' })
        .expect(200);
      await request(server)
        .get('/payments/pending')
        .set('Authorization', accountant)
        .expect(401);
      accountant = await login('accountant');
    });

    it('can pause access without removing a member from the fund or reviving their old token', async () => {
      const change = (token: string, isSuspended: boolean) =>
        request(server)
          .patch('/users/' + userId)
          .set('Authorization', token)
          .send({ isSuspended });
      await change(admin, true).expect(403);
      await change(root, true).expect(200);
      await request(server)
        .get('/auth/me')
        .set('Authorization', member)
        .expect(401);
      await request(server)
        .post('/auth/login')
        .send(credentials('member'))
        .expect(403);
      const users = await request(server)
        .get('/users')
        .set('Authorization', root)
        .expect(200);
      expect(users.body).toContainEqual(
        expect.objectContaining({
          id: userId,
          isSuspended: true,
          isApproved: true,
        }),
      );
      const directory = await request(server)
        .get('/users?view=directory')
        .set('Authorization', admin)
        .expect(200);
      expect(directory.body).toContainEqual(
        expect.objectContaining({ id: userId }),
      );
      expect(directory.text).not.toMatch(/isSuspended|sessionVersion/);
      const history = await request(server)
        .get('/audit')
        .set('Authorization', root)
        .expect(200);
      expect(history.body).toContainEqual(
        expect.objectContaining({
          action: 'suspend',
          targetId: userId,
          role: 'super_admin',
        }),
      );
      await change(root, false).expect(200);
      await request(server)
        .get('/auth/me')
        .set('Authorization', member)
        .expect(401);
      member = await login('member');
    });

    it('reserves all six bulk resets for the super admin', async () => {
      for (const route of [
        '/sheets/reset',
        '/salaries/reset',
        '/payments/reset',
        '/payments/opening-balances/reset',
        '/settings/reset',
        '/expenses/reset/all',
      ]) {
        for (const token of [admin, accountant, member]) {
          await request(server)
            .delete(route)
            .set('Authorization', token)
            .expect(403);
        }
        await request(server)
          .delete(route)
          .set('Authorization', root)
          .expect(200);
      }
      const log = await request(server)
        .get('/audit')
        .set('Authorization', root)
        .expect(200);
      expect(
        (log.body as { action: string }[]).filter((entry) =>
          entry.action.includes('reset'),
        ),
      ).toHaveLength(6);
    });

    it('only shows the super admin a history of successful staff changes without sensitive inputs', async () => {
      for (const token of [admin, accountant, member]) {
        await request(server)
          .get('/audit')
          .set('Authorization', token)
          .expect(403);
      }
      const log = await request(server)
        .get('/audit')
        .set('Authorization', root)
        .expect(200);
      expect(log.body).toContainEqual(
        expect.objectContaining({ action: 'approve', role: 'admin' }),
      );
      expect(log.text).not.toMatch(/email|password|nid|token|auth\/login/);
    });

    describe('notifications', () => {
      const get = (token: string, path: string) =>
        request(server)
          .get('/notifications/' + path)
          .set('Authorization', token);
      const remove = (token: string, path: string) =>
        request(server)
          .delete('/notifications/' + path)
          .set('Authorization', token);

      it('lets members read only their own notifications and never delete them', async () => {
        const repo = app.get(DataSource).getRepository(Notification);
        const [other, payment, project] = await repo.save([
          { userId: staff, message: 'Project' },
          { userId, message: 'Payment' },
          { userId, message: 'Project' },
        ]);
        await request(server).delete('/notifications/all').expect(401);
        await remove(member, 'my/' + payment.id).expect(404);
        await remove(member, 'my?throughId=' + project.id).expect(404);
        const read = (id: number) =>
          request(server)
            .patch('/notifications/' + id + '/read')
            .set('Authorization', member);
        await read(other.id).expect(404);
        await read(payment.id).expect(200);
        const inbox = await get(member, 'my')
          .expect('Cache-Control', 'private, no-store')
          .expect(200);
        const items = inbox.body as Notification[];
        expect(items.every((item) => item.userId === userId)).toBe(true);
        expect(items).toEqual(
          expect.arrayContaining([
            expect.objectContaining({ id: payment.id, isRead: true }),
            expect.objectContaining({ id: project.id, isRead: false }),
          ]),
        );
        await request(server)
          .patch('/notifications/read-all')
          .set('Authorization', member)
          .expect(200);
        expect(await repo.existsBy({ id: project.id, isRead: true })).toBe(
          true,
        );
        expect(await repo.existsBy({ id: other.id, isRead: false })).toBe(true);
      });

      it('keeps monthly alerts from returning after the super admin deletes them', async () => {
        const service = app.get(NotificationsService);
        const repo = app.get(DataSource).getRepository(Notification);
        const old = await repo.save({
          userId,
          message:
            '1/2026 মাসের পেমেন্ট এখনও জমা হয়নি। অনুগ্রহ করে দ্রুত জমা দিন।',
        });
        await service.onModuleInit();
        await remove(root, 'all/' + old.id).expect(200);
        const remind = () =>
          service.notifyMonthly([userId, staff], 'reminder', 1, 2026);
        await Promise.all([remind(), remind()]);
        const sent = await repo.findBy({ message: old.message });
        expect(sent).toEqual([expect.objectContaining({ userId: staff })]);
        await remove(root, 'all?throughId=' + sent[0].id).expect(200);
        await remind();
        expect(await repo.count()).toBe(0);
        await service.notifyMonthly([userId], 'sheet', 1, 2026);
        await service.notifyMonthly([userId], 'reminder', 2, 2026);
        expect(await repo.countBy({ userId })).toBe(2);
      });

      it('only allows the super admin to review and delete across inboxes', async () => {
        const repo = app.get(DataSource).getRepository(Notification);
        const rows = await repo.save(
          Array.from({ length: 31 }, (_, i) => ({
            userId: i % 2 ? userId : staff,
            message: 'Payment ' + i,
          })),
        );
        const latest = rows[30].id;
        const secretaryId = await register('alerts-secretary');
        try {
          await app.get(UsersService).update(secretaryId, {
            isApproved: true,
            role: 'general_secretary',
          });
          const secretary = await login('alerts-secretary');
          for (const token of [member, admin, accountant, secretary]) {
            await get(token, 'all').expect(403);
            await remove(token, 'all/' + latest).expect(403);
            await remove(token, 'all?throughId=' + latest).expect(403);
          }
        } finally {
          await request(server)
            .delete('/users/' + secretaryId)
            .set('Authorization', root)
            .expect(200);
        }
        const first = await get(root, 'all').expect(200);
        const { items, next } = first.body as {
          items: Notification[];
          next: number;
        };
        expect(items).toHaveLength(30);
        expect(items[0]).toMatchObject({ id: latest, userId: staff });
        expect(next).toBe(rows[1].id);
        const page = await get(root, 'all?before=' + next).expect(200);
        expect((page.body as { items: Notification[] }).items[0].id).toBe(
          rows[0].id,
        );
        await remove(root, 'all/' + latest).expect(200);
        expect(await repo.existsBy({ id: latest })).toBe(false);
        expect(await repo.existsBy({ id: rows[29].id })).toBe(true);
        await remove(root, 'all').expect(400);
        const incoming = await repo.save({ userId, message: 'New reminder' });
        await remove(root, 'all?throughId=' + latest).expect(200);
        expect(await repo.find()).toEqual([
          expect.objectContaining({ id: incoming.id }),
        ]);
        const log = await request(server)
          .get('/audit')
          .set('Authorization', root);
        expect(log.body).toContainEqual(
          expect.objectContaining({
            action: 'DELETE /notifications/all/:id',
            targetId: latest,
          }),
        );
        expect(log.body).toContainEqual(
          expect.objectContaining({ action: 'DELETE /notifications/all' }),
        );
        expect(log.text).not.toContain('/notifications/my');
      });
    });

    describe('committee elections', () => {
      const get = (token: string, url = '/elections') =>
        request(server).get(url).set('Authorization', token);
      const post = (token: string, url: string, data: object = {}) =>
        request(server).post(url).set('Authorization', token).send(data);
      const remove = (token: string, url: string) =>
        request(server).delete(url).set('Authorization', token);
      const draft = () => ({
        title: 'বার্ষিক নির্বাচন',
        positions: [
          { name: 'সভাপতি', candidateIds: [userId, staff] },
          { name: 'সম্পাদক', candidateIds: [staff] },
        ],
      });
      const create = async (title = draft().title) => {
        const created = await post(root, '/elections', {
          ...draft(),
          title,
        }).expect(201);
        return '/elections/' + (created.body as { id: number }).id;
      };
      const choices = (president: number, secretary: number | null) => [
        { position: 'সভাপতি', candidateId: president },
        { position: 'সম্পাদক', candidateId: secretary },
      ];
      const positionsUrl = '/elections/positions';
      beforeAll(async () => {
        const source = app.get(DataSource);
        const migration = readFileSync(
          'scripts/add-election-positions.sql',
          'utf8',
        );
        await source.query(migration);
        await source.query(migration);
        const legacy = [
          { name: 'সভাপতি', candidates: [{ id: userId, name: 'member' }] },
        ];
        const [row] = await source.query<{ id: number }[]>(
          'INSERT INTO election (title, positions) VALUES ($1, $2) RETURNING id',
          ['Legacy election', JSON.stringify(legacy)],
        );
        await app.get(ElectionsService).onModuleInit();
        await app.get(ElectionsService).onModuleInit();
        expect((await get(root)).body).toContainEqual(
          expect.objectContaining({ id: row.id, positions: legacy }),
        );
        await remove(root, '/elections/' + row.id).expect(200);
        await post(root, positionsUrl, { name: 'সম্পাদক' }).expect(201);
      });

      it('limits position settings to the super admin and validates new and edited ballots', async () => {
        await request(server).get(positionsUrl).expect(401);
        for (const token of [member, accountant, admin]) {
          await get(token, positionsUrl).expect(403);
          await post(token, positionsUrl, { name: 'কোষাধ্যক্ষ' }).expect(403);
        }
        const list = await get(root, positionsUrl).expect(200);
        expect(list.body).toMatchObject([
          { name: 'সভাপতি' },
          { name: 'সম্পাদক' },
        ]);
        for (const name of ['    ', 'a'.repeat(81), 42]) {
          await post(root, positionsUrl, { name }).expect(400);
        }
        const custom = {
          title: 'বিশেষ নির্বাচন',
          positions: [{ name: 'ক্রীড়া সম্পাদক', candidateIds: [userId] }],
        };
        await post(root, '/elections', custom).expect(400);
        const added = await post(root, positionsUrl, {
          name: '  ক্রীড়া   সম্পাদক ',
        }).expect(201);
        expect(added.body).toMatchObject({ name: 'ক্রীড়া সম্পাদক' });
        await post(root, positionsUrl, {
          name: 'ক্রীড়া সম্পাদক'.normalize(),
        }).expect(409);
        const created = await post(root, '/elections', custom).expect(201);
        const path = '/elections/' + (created.body as { id: number }).id;
        await request(server)
          .patch(path)
          .set('Authorization', root)
          .send({
            ...custom,
            positions: [{ name: 'Unknown', candidateIds: [userId] }],
          })
          .expect(400);
        await post(root, path + '/open').expect(201);
        await post(root, positionsUrl, { name: 'সহসভাপতি' }).expect(201);
        await post(member, path + '/vote', {
          choices: [{ position: 'ক্রীড়া সম্পাদক', candidateId: userId }],
        }).expect(201);
        await post(root, path + '/close').expect(201);
        expect((await get(member)).body).toMatchObject([
          { positions: [{ name: 'ক্রীড়া সম্পাদক', winnerIds: [userId] }] },
        ]);
        await remove(root, path).expect(200);
      });

      it('keeps drafts and management private, validates nominees and freezes the electorate', async () => {
        await request(server).get('/elections').expect(401);
        for (const token of [admin, accountant, member]) {
          await get(token, '/elections/candidates').expect(403);
          await post(token, '/elections', draft()).expect(403);
        }
        const lateId = await register('late');
        const nominees = await get(root, '/elections/candidates').expect(200);
        expect(nominees.body).toHaveLength(3);
        expect(nominees.text).not.toMatch(/email|phone|super_admin|late/);
        for (const candidateIds of [
          [],
          [userId, userId],
          [ownerId],
          [lateId],
        ]) {
          await post(root, '/elections', {
            title: 'A',
            positions: [{ name: 'সভাপতি', candidateIds }],
          }).expect(400);
        }
        const position = draft().positions[0];
        await post(root, '/elections', {
          title: 'A',
          positions: [position, { ...position, name: ' সভাপতি ' }],
        }).expect(400);
        const url = await create();
        await get(member).expect(200, []);
        await request(server)
          .patch(url)
          .set('Authorization', root)
          .send({ ...draft(), title: 'Edited' })
          .expect(200);
        await post(member, url + '/vote', {
          choices: choices(userId, null),
        }).expect(409);
        await post(admin, url + '/open').expect(403);
        await post(root, url + '/open', {
          endsAt: '2000-01-01T00:00:00Z',
        }).expect(400);
        await post(root, url + '/open').expect(201);
        await request(server)
          .patch(url)
          .set('Authorization', root)
          .send(draft())
          .expect(409);
        await remove(root, url).expect(409);
        await remove(root, url + '?status=open').expect(400);
        await remove(root, url + '/notifications').expect(409);
        await request(server)
          .patch('/users/' + lateId)
          .set('Authorization', root)
          .send({ isApproved: true })
          .expect(200);
        const late = await login('late');
        expect((await get(late, '/elections/active')).body).toMatchObject([
          { eligible: false, hasVoted: false },
        ]);
        expect((await get(late)).body).toMatchObject([
          { title: 'Edited', eligible: false, electorate: 3 },
        ]);
        await post(late, url + '/vote', {
          choices: choices(userId, null),
        }).expect(403);
        await request(server)
          .delete('/users/' + lateId)
          .set('Authorization', root)
          .expect(200);
        await post(root, url + '/close').expect(201);
        expect((await get(member)).body).toMatchObject([
          {
            status: 'closed',
            turnout: 0,
            positions: [{ winnerIds: [] }, { winnerIds: [] }],
          },
        ]);
      });

      it('counts one anonymous ballot per member under concurrency and only reveals final results', async () => {
        const secretaryId = await register('secretary');
        await request(server)
          .patch('/users/' + secretaryId)
          .set('Authorization', root)
          .send({ isApproved: true, role: 'general_secretary' })
          .expect(200);
        const url = await create();
        const vote = (token: string, items: object[]) =>
          post(token, url + '/vote', { choices: items });
        const first = choices(userId, staff);
        const second = choices(staff, null);
        await post(root, url + '/open').expect(201);
        await post(root, url + '/open').expect(409);
        await post(admin, url + '/close').expect(403);
        await vote(root, first).expect(403);
        for (const invalid of [
          first.slice(0, 1),
          [first[0], first[0]],
          choices(userId, userId),
          [first[0], { position: 'সম্পাদক' }],
          [first[0], { ...first[1], position: 'Unknown' }],
        ]) {
          await vote(member, invalid).expect(400);
        }
        const attempts = await Promise.all([
          vote(member, first),
          vote(member, second),
        ]);
        expect(attempts.map((r) => r.status).sort()).toEqual([201, 409]);
        expect(attempts.find((r) => r.status === 201)?.body).toEqual({
          hasVoted: true,
        });
        const other = attempts[0].status === 201 ? second : first;
        const secretary = await login('secretary');
        await Promise.all([
          vote(accountant, other).expect(201),
          vote(admin, first).expect(201),
          vote(secretary, second).expect(201),
        ]);
        for (const token of [root, member]) {
          const list = await get(token)
            .expect(200)
            .expect('Cache-Control', 'private, no-store');
          const [open] = list.body as object[];
          expect(open).toMatchObject({
            status: 'open',
            turnout: 4,
            hasVoted: token === member,
          });
          expect(JSON.stringify(open)).not.toMatch(
            /tallies|votes|choices|winnerIds|abstentions|userId|viewer/,
          );
        }
        await post(root, url + '/close').expect(201);
        await remove(secretary, url).expect(403);
        await remove(secretary, url + '/notifications').expect(403);
        await vote(member, first).expect(409);
        await post(root, url + '/open').expect(409);
        expect(((await get(member)).body as object[])[0]).toMatchObject({
          status: 'closed',
          electorate: 4,
          turnout: 4,
          positions: [
            {
              winnerIds: [userId, staff],
              candidates: [{ votes: 2 }, { votes: 2 }],
              abstentions: 0,
            },
            { winnerIds: [staff], candidates: [{ votes: 2 }], abstentions: 2 },
          ],
        });
        const log = await get(root, '/audit');
        expect(log.text).toContain('POST /elections/:id/open');
        expect(log.text).not.toContain('/vote');
        const participation: object[] = await app
          .get(DataSource)
          .query('SELECT * FROM election_voter');
        for (const row of participation) {
          expect(Object.keys(row).sort()).toEqual([
            'electionId',
            'hasVoted',
            'userId',
          ]);
        }
      });

      it('enforces the optional voting deadline even without an explicit close request', async () => {
        const url = await create();
        await post(root, url + '/open', {
          endsAt: new Date(Date.now() + 60000).toISOString(),
        }).expect(201);
        await app
          .get(DataSource)
          .query('UPDATE election SET "endsAt" = now() WHERE id = $1', [
            url.split('/').pop(),
          ]);
        await post(member, url + '/vote', {
          choices: choices(staff, null),
        }).expect(409);
        expect(((await get(member)).body as object[])[0]).toMatchObject({
          status: 'closed',
          turnout: 0,
        });
        await remove(root, url).expect(200);
      });

      it('shows live turnout and the viewer’s status without ballots on the dashboard', async () => {
        const active = '/elections/active';
        await request(server).get(active).expect(401);
        const first = await create('প্রথম নির্বাচন');
        const second = await create('দ্বিতীয় নির্বাচন');
        await get(root, active).expect(200, []);
        await post(root, first + '/open').expect(201);
        const endsAt = new Date(Date.now() + 60000).toISOString();
        await post(root, second + '/open', { endsAt }).expect(201);
        const [later, earlier] = (await get(member)).body as {
          openedAt: string;
        }[];
        expect((await get(member, active)).body).toMatchObject([
          { turnout: 0 },
          { turnout: 0 },
        ]);
        await post(member, first + '/vote', {
          choices: choices(userId, null),
        }).expect(201);

        const rows = [
          {
            id: Number(second.split('/').pop()),
            title: 'দ্বিতীয় নির্বাচন',
            openedAt: later.openedAt,
            endsAt,
            positionCount: 2,
            electorate: 4,
            turnout: 0,
            eligible: true,
            hasVoted: false,
          },
          {
            id: Number(first.split('/').pop()),
            title: 'প্রথম নির্বাচন',
            openedAt: earlier.openedAt,
            endsAt: null,
            positionCount: 2,
            electorate: 4,
            turnout: 1,
            eligible: true,
            hasVoted: true,
          },
        ];
        await get(member, active)
          .expect('Cache-Control', 'private, no-store')
          .expect(200, rows);
        await get(accountant, active).expect(
          200,
          rows.map((row) => ({ ...row, hasVoted: false })),
        );
        await get(root, active).expect(
          200,
          rows.map((row) => ({ ...row, eligible: false, hasVoted: false })),
        );
        await post(root, first + '/close').expect(201);
        await get(member, active).expect(200, [rows[0]]);
        await app
          .get(DataSource)
          .query('UPDATE election SET "endsAt" = now() WHERE id = $1', [
            rows[0].id,
          ]);
        await get(member, active).expect(200, []);
      });

      it('limits removal to the super admin and keeps same-title elections and alerts separate', async () => {
        const data = app.get(DataSource);
        const first = await create();
        const second = await create();
        const a = { electionId: Number(first.split('/').pop()) };
        const b = { electionId: Number(second.split('/').pop()) };
        await remove(root, first + '/notifications').expect(409);
        for (const url of [first, second]) {
          await post(root, url + '/open').expect(201);
          await post(member, url + '/vote', {
            choices: choices(staff, null),
          }).expect(201);
          await post(root, url + '/close').expect(201);
        }
        for (const url of [first, first + '/notifications']) {
          await request(server).delete(url).expect(401);
          for (const token of [member, admin, accountant]) {
            await remove(token, url).expect(403);
          }
        }
        const results = await get(member).expect(200);
        await remove(root, first + '?status=draft').expect(409);
        expect(results.text).not.toContain('hasNotifications');
        const voters = await data.manager.countBy(ElectionVoter, a);
        expect(voters).toBeGreaterThan(0);
        expect(await data.manager.countBy(Notification, a)).toBe(voters);
        await request(server)
          .patch('/notifications/read-all')
          .set('Authorization', member)
          .expect(200);
        await remove(root, first + '/notifications').expect(200);
        expect(await data.manager.countBy(Notification, a)).toBe(0);
        expect(await data.manager.countBy(Notification, b)).toBe(voters);
        expect(await data.manager.countBy(ElectionVoter, a)).toBe(voters);
        expect((await get(member)).body).toEqual(results.body);
        const list = (await get(root)).body as object[];
        expect(list[0]).toMatchObject({
          id: b.electionId,
          hasNotifications: true,
        });
        expect(list[1]).toMatchObject({
          id: a.electionId,
          hasNotifications: false,
        });

        await remove(root, second + '?status=closed').expect(200);
        expect(await data.manager.countBy(Notification, b)).toBe(0);
        expect(await data.manager.countBy(ElectionVoter, b)).toBe(0);
        expect((await get(member)).body).toEqual(
          (results.body as object[]).slice(1),
        );
        await remove(root, second).expect(404);
        await remove(root, first).expect(200);
        const log = await get(root, '/audit');
        expect(log.text).toContain('DELETE /elections/:id/notifications');
        expect(log.body).toContainEqual(
          expect.objectContaining({
            action: 'DELETE /elections/:id',
            targetId: b.electionId,
          }),
        );
      });

      it('links pre-upgrade alerts to their original election before removing them', async () => {
        const data = app.get(DataSource);
        const title = 'পুরোনো নির্বাচন';
        const first = await create(title);
        const second = await create(title);
        const ids = [first, second].map((url) => Number(url.split('/').pop()));
        for (const url of [first, second]) {
          await post(root, url + '/open').expect(201);
          await post(root, url + '/close').expect(201);
        }
        const alerts = data.getRepository(Notification);
        const copies = (electionId: number) =>
          alerts.find({ where: { electionId }, order: { id: 'ASC' } });
        expect((await copies(ids[0]))[0].message).toContain('গোপনে ভোট দিন');
        await data.query(
          'UPDATE notification SET message = $2 WHERE "electionId" = ANY($1)',
          [
            ids,
            `“${title}” নির্বাচন শুরু হয়েছে। ভোট দিতে নির্বাচন মেনুতে যান।`,
          ],
        );
        const originals = await Promise.all(ids.map(copies));
        await data.query(
          'UPDATE notification SET "electionId" = NULL WHERE "electionId" = ANY($1)',
          [ids],
        );
        const unrelated = await alerts.save({
          userId,
          message: originals[0][0].message,
          createdAt: new Date('2000-01-01T00:00:00Z'),
        });
        await app.get(ElectionsService).onModuleInit();
        await app.get(ElectionsService).onModuleInit();
        expect(await Promise.all(ids.map(copies))).toEqual(originals);
        await remove(root, first + '/notifications').expect(200);
        expect(await copies(ids[0])).toHaveLength(0);
        expect(await copies(ids[1])).toEqual(originals[1]);
        await remove(root, second).expect(200);
        expect(await alerts.existsBy({ id: unrelated.id })).toBe(true);
      });

      it('rechecks suspended nominees on opening and allows deleting unpublished drafts', async () => {
        const url = await create();
        const users = app.get(UsersService);
        await users.update(staff, { isSuspended: true });
        try {
          await post(root, url + '/open').expect(400);
          const nominees = await get(root, '/elections/candidates').expect(200);
          expect(nominees.body).not.toContainEqual(
            expect.objectContaining({ id: staff }),
          );
          await request(server)
            .delete(url)
            .set('Authorization', admin)
            .expect(403);
          await request(server)
            .delete(url)
            .set('Authorization', root)
            .expect(200);
          await post(root, url + '/open').expect(404);
        } finally {
          await users.update(staff, { isSuspended: false });
        }
      });

      it('never changes a published result when closing and voting race', async () => {
        const url = await create();
        await post(root, url + '/open').expect(201);
        const [vote] = await Promise.all([
          post(member, url + '/vote', { choices: choices(staff, null) }),
          post(root, url + '/close').expect(201),
        ]);
        expect([201, 409]).toContain(vote.status);
        const count = vote.status === 201 ? 1 : 0;
        const [published] = (await get(member)).body as object[];
        expect(published).toMatchObject({
          status: 'closed',
          turnout: count,
          positions: [
            { candidates: [{ votes: 0 }, { votes: count }] },
            { abstentions: count },
          ],
        });
        await post(accountant, url + '/vote', {
          choices: choices(userId, staff),
        }).expect(409);
        expect(((await get(member)).body as object[])[0]).toEqual(published);
      });
    });

    describe('share pricing and accounting hub', () => {
      const post = (url: string, data: object, token = accountant) =>
        request(server).post(url).set('Authorization', token).send(data);
      const get = (url: string) =>
        request(server).get(url).set('Authorization', accountant).expect(200);
      const signup = (data: object) =>
        request(server)
          .post('/auth/register')
          .send({ name: 'New', ...credentials('new'), ...data });

      it('upgrades legacy 1x and 2x members without repricing or overwriting later settings', async () => {
        const runner = app.get(DataSource).createQueryRunner();
        const migration = readFileSync(
          'scripts/add-shares-and-accounts.sql',
          'utf8',
        );
        try {
          await runner.query(`
            CREATE SCHEMA legacy;
            SET search_path TO legacy;
            CREATE TABLE "user" (id serial PRIMARY KEY, role varchar, "monthlyAmount" integer);
            CREATE TABLE payment (id serial PRIMARY KEY);
            CREATE TABLE expense (id serial PRIMARY KEY);
            CREATE TABLE fine (id serial PRIMARY KEY);
            INSERT INTO fine DEFAULT VALUES;
            CREATE TABLE monthly_sheet (id serial PRIMARY KEY);
            INSERT INTO "user" (role, "monthlyAmount") VALUES ('member', 200), ('accountant', 400), ('super_admin', 0);
          `);
          await runner.query(migration);
          expect(
            await runner.query('SELECT "shareCount" FROM "user" ORDER BY id'),
          ).toEqual([{ shareCount: 1 }, { shareCount: 2 }, { shareCount: 0 }]);
          const billsMigration = readFileSync(
            'scripts/add-income-bills.sql',
            'utf8',
          );
          await runner.query(billsMigration);
          await runner.query(billsMigration);
          expect(
            await runner.query('SELECT "headId", "billDate" FROM fine'),
          ).toEqual([{ headId: null, billDate: null }]);
          await runner.query('UPDATE share_settings SET "sharePrice" = 150');
          await runner.query(
            'UPDATE "user" SET "shareCount" = 4, "monthlyAmount" = 600 WHERE id = 1',
          );
          await runner.query(migration);
          expect(
            await runner.query(
              'SELECT "shareCount", "sharePrice" FROM "user" CROSS JOIN share_settings WHERE "user".id = 1',
            ),
          ).toEqual([{ shareCount: 4, sharePrice: 150 }]);
        } finally {
          await runner.query('RESET search_path');
          await runner.release();
        }
      });

      it('allows only the operator to price shares and preserves past dues and receipts', async () => {
        const source = app.get(DataSource);
        const patch = (id: number, data: object, token = root) =>
          request(server)
            .patch('/users/' + id)
            .set('Authorization', token)
            .send(data);
        await request(server)
          .get('/settings/shares')
          .expect(200, { sharePrice: 200 });
        for (const token of [admin, member, accountant]) {
          await post('/settings/shares', { sharePrice: 300 }, token).expect(
            403,
          );
          await patch(userId, { shareCount: 3 }, token).expect(403);
        }
        await patch(userId, { monthlyAmount: 400 }).expect(400);
        await patch(userId, { shareCount: 0 }).expect(400);
        await post('/settings/shares', { sharePrice: -1 }, root).expect(400);
        await signup({ monthlyAmount: 1 }).expect(400);
        await signup({ shareCount: 1.5 }).expect(400);
        await signup({ shareCount: true }).expect(400);
        const registered = await signup({ shareCount: '3' }).expect(201);
        const id = (registered.body as { data: { id: number } }).data.id;
        const bills = '/payments/bills/' + id;
        await patch(id, { isApproved: true }).expect(200);
        expect((await get(bills)).body).toMatchObject({
          dues: [{ ...period, amount: 600 }],
        });
        const newToken = await login('new');
        await source.query('UPDATE "user" SET "createdAt" = $1 WHERE id = $2', [
          new Date(period.year, period.month - 2, 1),
          id,
        ]);
        await post(
          '/settings/opening-balance',
          {
            openingMonth: 1,
            openingYear: period.year - 1,
            openingCashInHand: 0,
            openingTotalProfit: 0,
            openingTotalInvested: 0,
          },
          root,
        ).expect(201);
        await post('/settings/shares', { sharePrice: 250 }, root).expect(201);
        await request(server)
          .get('/settings/shares')
          .expect(200, { sharePrice: 250 });
        expect((await get(bills)).body).toMatchObject({
          dues: [{ amount: 600 }, { amount: 750 }],
        });
        const later = await request(server)
          .post('/auth/register')
          .field('name', 'Later')
          .field('email', 'later@example.com')
          .field('password', 'test1234')
          .field('shareCount', '3')
          .expect(201);
        const laterId = (later.body as { data: { id: number } }).data.id;
        expect((await get('/users')).body).toContainEqual(
          expect.objectContaining({
            id: laterId,
            shareCount: 3,
            monthlyAmount: 750,
          }),
        );
        await patch(id, { shareCount: 4 }).expect(200);
        expect((await get(bills)).body).toMatchObject({
          dues: [{ amount: 600 }, { amount: 1000 }],
        });
        expect((await get('/users?view=dues')).body).toContainEqual(
          expect.objectContaining({ id, monthlyDueAmount: 1600 }),
        );
        await post(
          '/payments',
          { ...period, paymentMethod: 'cash', expectedAmount: 1350 },
          newToken,
        ).expect(400);
        const fee = await post(
          '/fines',
          { userId: id, amount: 25, reason: 'test' },
          root,
        ).expect(201);
        const submit = await post(
          '/payments',
          {
            ...period,
            paymentMethod: 'cash',
            expectedAmount: 1625,
            fineIds: [(fee.body as { id: number }).id],
          },
          newToken,
        ).expect(201);
        const paymentId = (submit.body as { data: { id: number } }).data.id;
        await post('/settings/shares', { sharePrice: 200 }, root).expect(201);
        await request(server)
          .patch('/payments/' + paymentId + '/status')
          .set('Authorization', accountant)
          .send({ status: 'approved' })
          .expect(200);
        expect((await sheetMember(id))?.displayAmount).toContain(
          '600 বকেয়া + 1000 চলতি = 1600 ৳ (+ জরিমানা: 25 ৳)',
        );
        expect((await get('/users?view=directory')).body).toContainEqual(
          expect.objectContaining({ id, shareCount: 4, monthlyAmount: 800 }),
        );
      });

      it('validates head types, groups receipts and expenses and prevents duplicate bills', async () => {
        const income = { type: 'income', name: '  Special   donation ' };
        await post('/account-heads', income, member).expect(403);
        await post('/account-heads', { type: 'expense', name: '   ' }).expect(
          400,
        );
        const head = await post('/account-heads', income).expect(201);
        const headId = (head.body as { id: number }).id;
        await post('/account-heads', {
          type: 'income',
          name: 'Special Donation',
        }).expect(409);
        const expense = await post('/account-heads', {
          type: 'expense',
          name: 'Supplies',
        }).expect(201);
        const expenseId = (expense.body as { id: number }).id;
        const date = new Date().toLocaleDateString('en-CA');
        const bill = { date, amount: 321.5, title: 'Paper' };
        await post('/expenses', bill).expect(400);
        await post('/expenses', { ...bill, headId }).expect(400);
        await post('/expenses', { ...bill, headId: expenseId }).expect(201);
        const receipt = { userId, headId, amount: 123.45, paymentDate: date };
        const bills = '/payments/bills/' + userId;
        const before = (await get(bills)).body as {
          advances: { month: number; year: number }[];
        };
        await post('/payments/manual', { ...receipt, months: [period] }).expect(
          400,
        );
        await post('/payments/manual', {
          ...receipt,
          headId: expenseId,
        }).expect(400);
        await post('/payments/manual', receipt).expect(400);
        const charge = {
          userId,
          headId,
          amount: receipt.amount,
          billDate: date,
          ...period,
        };
        await post('/income-bills', charge, member).expect(403);
        await post('/income-bills', { ...charge, headId: expenseId }).expect(
          400,
        );
        const entry = await post('/income-bills', charge, admin).expect(201);
        const fineIds = [(entry.body as { id: number }).id];
        const receive = {
          userId,
          fineIds,
          amount: receipt.amount,
          paymentDate: date,
        };
        await post('/payments/manual', { ...receive, amount: 1 }).expect(400);
        await post('/payments/manual', receive).expect(201);
        await post('/payments/manual', receive).expect(400);
        expect((await get(bills)).body).toEqual(before);
        const { month, year } = before.advances[0];
        const advance = { userId, months: [{ month, year }] };
        await post('/payments/manual', { ...advance, amount: 1 }).expect(400);
        await post('/payments/manual', {
          userId,
          months: [{ month: 13, year }],
        }).expect(400);
        const results = await Promise.all([
          post('/payments/manual', advance),
          post('/payments/manual', advance),
        ]);
        expect(results.map((r) => r.status).sort()).toEqual([201, 400]);
        expect((await get('/payments?view=review')).text).toContain(
          'Special donation',
        );
        expect((await get('/expenses')).text).toContain('Supplies');
        const ledger = await get(
          `/reports/ledger?startDate=${period.year}-01-01&endDate=${period.year}-12-31`,
        );
        const { incomes, expenses } = ledger.body as {
          incomes: object[];
          expenses: object[];
        };
        expect(incomes).toContainEqual({
          label: 'Special donation',
          amount: 123.45,
        });
        expect(expenses).toContainEqual({
          label: 'Expense: Supplies',
          amount: 321.5,
        });
        expect((await get(sheetPath)).body).toMatchObject({
          data: { totalOtherIncome: '123.45' },
        });
      });

      it('tracks a mixed receipt through submission, approval, reversal, rejection and deletion of its heads', async () => {
        const remove = (path: string, token = accountant) =>
          request(server).delete(path).set('Authorization', token);
        const date = new Date().toLocaleDateString('en-CA');
        const create = async (name: string, amount: number) => {
          const dto = { type: 'income', name };
          const head = await post('/account-heads', dto).expect(201);
          const headId = (head.body as { id: number }).id;
          const charge = {
            userId,
            headId,
            amount,
            ...period,
            billDate: date,
            note: 'test entry',
          };
          const entry = await post('/income-bills', charge).expect(201);
          await remove('/account-heads/' + headId, member).expect(403);
          await remove('/account-heads/' + headId).expect(200);
          expect((await get('/account-heads')).text).not.toContain(name);
          await post('/income-bills', charge).expect(400);
          await post('/account-heads', dto)
            .expect(201)
            .expect((res) => {
              expect(res.body).toMatchObject({ id: headId });
            });
          return (entry.body as { id: number }).id;
        };
        const first = await create('Event fee', 20.25);
        const second = await create('Entry fee', 30.5);
        const expectStatus = async (status: string) => {
          const bills = await get('/income-bills');
          expect(bills.text).not.toMatch(/email|password|chargeHistory/);
          expect(bills.body).toEqual(
            expect.arrayContaining([
              expect.objectContaining({
                user: { id: userId, name: 'member' },
                automatic: true,
                ...period,
                status,
                amount: 200,
              }),
              expect.objectContaining({
                id: first,
                name: 'Event fee',
                automatic: false,
                amount: 20.25,
                status,
              }),
              expect.objectContaining({
                id: second,
                name: 'Entry fee',
                automatic: false,
                amount: 30.5,
                status,
              }),
            ]),
          );
        };
        await expectStatus('unpaid');
        const fineIds = [first, second];
        const submission = await post(
          '/payments',
          { ...period, fineIds, expectedAmount: 250.75, paymentMethod: 'cash' },
          member,
        ).expect(201);
        const payment = (submission.body as { data: { id: number } }).data;
        expect(payment).toMatchObject({
          billItems: [
            { name: 'Event fee', amount: 20.25 },
            { name: 'Entry fee', amount: 30.5 },
          ],
        });
        await expectStatus('pending');
        await remove('/income-bills/' + first).expect(400);
        await post('/payments/manual', { userId, fineIds }).expect(400);
        const change = (status: string) =>
          request(server)
            .patch('/payments/' + payment.id + '/status')
            .set('Authorization', accountant)
            .send({ status })
            .expect(200);
        await change('approved');
        await expectStatus('paid');
        await remove('/income-bills/' + first).expect(400);
        const sheet = (await get(sheetPath)).body as {
          data: { incomeByHead: object[]; expensesByHead: object[] };
        };
        expect(sheet.data).toMatchObject({
          totalOtherIncome: '174.20',
          totalFineIncome: '25.00',
        });
        expect(sheet.data.incomeByHead).toEqual(
          expect.arrayContaining([
            { label: 'Event fee', amount: 20.25 },
            { label: 'Entry fee', amount: 30.5 },
          ]),
        );
        expect(sheet.data.expensesByHead).toContainEqual({
          label: 'Supplies',
          amount: 321.5,
        });
        expect((await sheetMember(userId))?.displayAmount).toContain(
          'Event fee',
        );
        const ledger = await get(
          `/reports/ledger?startDate=${period.year}-01-01&endDate=${period.year}-12-31`,
        );
        expect((ledger.body as { incomes: object[] }).incomes).toEqual(
          expect.arrayContaining([
            { label: 'Event fee', amount: 20.25 },
            { label: 'Entry fee', amount: 30.5 },
          ]),
        );
        await change('pending');
        await expectStatus('pending');
        expect((await get(sheetPath)).body).toMatchObject({
          data: { totalOtherIncome: '123.45' },
        });
        await change('rejected');
        await expectStatus('unpaid');
        await remove('/income-bills/' + first, admin).expect(200);
        await remove('/income-bills/' + second).expect(200);
      });
    });
  });
});
