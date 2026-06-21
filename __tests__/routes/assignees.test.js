const express = require('express');
const request = require('supertest');

// DB接続をモック化する
jest.mock('../../src/db/pool', () => ({ query: jest.fn() }));
const pool = require('../../src/db/pool');

const assigneesRouter = require('../../src/routes/assignees');

// テスト用の最小Expressアプリ
const app = express();
app.use(express.json());
app.use('/api/assignees', assigneesRouter);

// テスト用の固定データ
const ASSIGNEE_1 = { id: 1, name: 'Tanaka', created_at: '2026-06-21T00:00:00.000Z' };
const ASSIGNEE_2 = { id: 2, name: 'Suzuki', created_at: '2026-06-21T00:00:00.000Z' };

let consoleErrorSpy;
beforeEach(() => {
  jest.clearAllMocks();
  consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  consoleErrorSpy.mockRestore();
});

// ============================================================
// GET /api/assignees
// ============================================================
describe('GET /api/assignees', () => {
  // --- 正常系 ---
  test('担当者一覧を返す (200)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [ASSIGNEE_1, ASSIGNEE_2] });

    // Act
    const res = await request(app).get('/api/assignees');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual([ASSIGNEE_1, ASSIGNEE_2]);
  });

  test('id 昇順で返す (200)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [ASSIGNEE_1, ASSIGNEE_2] });

    // Act
    const res = await request(app).get('/api/assignees');

    // Assert
    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY id ASC')
    );
  });

  // --- エッジケース ---
  test('担当者が0件のとき空配列を返す (200)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [] });

    // Act
    const res = await request(app).get('/api/assignees');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // --- 異常系 ---
  test('DB エラーは 500（内部エラーを漏らさない）', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).get('/api/assignees');

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// POST /api/assignees
// ============================================================
describe('POST /api/assignees', () => {
  // --- 正常系 ---
  test('name を指定して担当者を登録できる (201)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [ASSIGNEE_1] });

    // Act
    const res = await request(app).post('/api/assignees').send({ name: 'Tanaka' });

    // Assert
    expect(res.status).toBe(201);
    expect(res.body).toEqual(ASSIGNEE_1);
  });

  // --- 異常系 ---
  test('name が未指定のとき 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/assignees').send({});

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'name は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('name が空文字のとき 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/assignees').send({ name: '' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'name は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('name が空白のみのとき 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/assignees').send({ name: '   ' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'name は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('name が 101 文字以上のとき 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/assignees').send({ name: 'a'.repeat(101) });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('100 文字以内');
    expect(pool.query).not.toHaveBeenCalled();
  });

  // --- エッジケース ---
  test('name がちょうど 100 文字は登録できる (201)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [ASSIGNEE_1] });

    // Act
    const res = await request(app).post('/api/assignees').send({ name: 'a'.repeat(100) });

    // Assert
    expect(res.status).toBe(201);
  });

  // --- 異常系 ---
  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).post('/api/assignees').send({ name: 'Tanaka' });

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});
