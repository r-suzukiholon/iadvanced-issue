const express = require('express');
const request = require('supertest');

// DB接続をモック化する
jest.mock('../../src/db/pool', () => ({ query: jest.fn() }));
const pool = require('../../src/db/pool');

const inquiriesRouter = require('../../src/routes/inquiries');

// テスト用の最小Expressアプリ（app.jsのlisten()を起動しないため独立して定義する）
const app = express();
app.use(express.json());
app.use('/api/inquiries', inquiriesRouter);

// テスト用の固定データ
const INQUIRY = {
  id: 1,
  title: 'ログインできない',
  body: '朝からログインできない状態です',
  status: '未対応',
  assignee_id: null,
  created_at: '2026-06-21T00:00:00.000Z',
  updated_at: '2026-06-21T00:00:00.000Z',
};

const COMMENT = {
  id: 1,
  inquiry_id: 1,
  body: '調査を開始しました',
  created_at: '2026-06-21T00:00:00.000Z',
};

let consoleErrorSpy;
beforeEach(() => {
  jest.clearAllMocks();
  // テスト中のconsole.errorを抑制する
  consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => {
  consoleErrorSpy.mockRestore();
});

// ============================================================
// GET /api/inquiries
// ============================================================
describe('GET /api/inquiries', () => {
  // --- 正常系 ---
  test('一覧を返す (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([INQUIRY]);
  });

  test('結果0件のとき空配列を返す (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    // Act
    const res = await request(app).get('/api/inquiries');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.data).toEqual([]);
  });

  test('status で絞り込む (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ status: '未対応' });

    // Assert
    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('status = $1'),
      expect.arrayContaining(['未対応'])
    );
  });

  test('assignee_id で絞り込む (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ assignee_id: '1' });

    // Assert
    expect(res.status).toBe(200);
    expect(pool.query).toHaveBeenCalledWith(
      expect.stringContaining('assignee_id = $1'),
      expect.arrayContaining([1])
    );
  });

  test('status と assignee_id を両方指定して絞り込む (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '0' }] })
      .mockResolvedValueOnce({ rows: [] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ status: '完了', assignee_id: '2' });

    // Assert
    expect(res.status).toBe(200);
    const [sql, params] = pool.query.mock.calls[0];
    expect(sql).toContain('status = $1');
    expect(sql).toContain('assignee_id = $2');
    expect(params).toEqual(expect.arrayContaining(['完了', 2]));
  });

  // --- 異常系 ---
  test('無効な status は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ status: 'invalid' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('文字列の assignee_id は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ assignee_id: 'abc' });

    // Assert
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  // --- エッジケース ---
  test('assignee_id=0 は 400（正の整数ではない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ assignee_id: '0' });

    // Assert
    expect(res.status).toBe(400);
  });

  test('assignee_id が負数は 400', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ assignee_id: '-1' });

    // Assert
    expect(res.status).toBe(400);
  });

  test('DB エラーは 500（内部エラーを漏らさない）', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).get('/api/inquiries');

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// POST /api/inquiries
// ============================================================
describe('POST /api/inquiries', () => {
  // --- 正常系 ---
  test('title・body・assignee_id を指定して登録できる (201)', async () => {
    // Arrange
    const created = { ...INQUIRY, assignee_id: 1 };
    pool.query.mockResolvedValue({ rows: [created] });

    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'ログインできない', body: '本文です', assignee_id: 1 });

    // Assert
    expect(res.status).toBe(201);
    expect(res.body).toEqual(created);
  });

  test('assignee_id なしで登録できる (201)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [INQUIRY] });

    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'ログインできない', body: '本文です' });

    // Assert
    expect(res.status).toBe(201);
    expect(res.body.assignee_id).toBeNull();
  });

  // --- 異常系 ---
  test('title なしは 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/inquiries').send({ body: '本文です' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'title は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('title が空白のみは 400', async () => {
    // Act
    const res = await request(app).post('/api/inquiries').send({ title: '   ', body: '本文です' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'title は必須です' });
  });

  test('title が 201 文字以上は 400', async () => {
    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'a'.repeat(201), body: '本文です' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('200 文字以内');
  });

  test('body なしは 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/inquiries').send({ title: 'タイトル' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'body は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('body が空白のみは 400', async () => {
    // Act
    const res = await request(app).post('/api/inquiries').send({ title: 'タイトル', body: '   ' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'body は必須です' });
  });

  test('body が 10001 文字以上は 400', async () => {
    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'タイトル', body: 'a'.repeat(10001) });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('10000 文字以内');
  });

  test('文字列の assignee_id は 400', async () => {
    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'タイトル', body: '本文です', assignee_id: 'abc' });

    // Assert
    expect(res.status).toBe(400);
  });

  // --- エッジケース ---
  test('title がちょうど 200 文字は登録できる (201)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [INQUIRY] });

    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'a'.repeat(200), body: '本文です' });

    // Assert
    expect(res.status).toBe(201);
  });

  test('body がちょうど 10000 文字は登録できる (201)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [INQUIRY] });

    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'タイトル', body: 'a'.repeat(10000) });

    // Assert
    expect(res.status).toBe(201);
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app)
      .post('/api/inquiries')
      .send({ title: 'タイトル', body: '本文です' });

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// GET /api/inquiries/:id
// ============================================================
describe('GET /api/inquiries/:id', () => {
  // --- 正常系 ---
  test('詳細を返す (200)', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries/1');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual(INQUIRY);
  });

  // --- 異常系 ---
  test('存在しない ID は 404', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [] });

    // Act
    const res = await request(app).get('/api/inquiries/999');

    // Assert
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: '指定された問い合わせが見つかりません' });
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).get('/api/inquiries/1');

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// PATCH /api/inquiries/:id
// ============================================================
describe('PATCH /api/inquiries/:id', () => {
  // --- 正常系 ---
  test('status のみ更新できる (200)', async () => {
    // Arrange
    const updated = { ...INQUIRY, status: '対応中' };
    pool.query.mockResolvedValue({ rows: [updated] });

    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ status: '対応中' });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('対応中');
  });

  test('assignee_id のみ更新できる (200)', async () => {
    // Arrange
    const updated = { ...INQUIRY, assignee_id: 2 };
    pool.query.mockResolvedValue({ rows: [updated] });

    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ assignee_id: 2 });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.assignee_id).toBe(2);
  });

  test('status と assignee_id を同時に更新できる (200)', async () => {
    // Arrange
    const updated = { ...INQUIRY, status: '対応中', assignee_id: 2 };
    pool.query.mockResolvedValue({ rows: [updated] });

    // Act
    const res = await request(app)
      .patch('/api/inquiries/1')
      .send({ status: '対応中', assignee_id: 2 });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('対応中');
    expect(res.body.assignee_id).toBe(2);
  });

  test('assignee_id を null にして担当者を解除できる (200)', async () => {
    // Arrange
    const updated = { ...INQUIRY, assignee_id: null };
    pool.query.mockResolvedValue({ rows: [updated] });

    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ assignee_id: null });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.assignee_id).toBeNull();
  });

  // --- 異常系 ---
  test('無効な status は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ status: 'invalid' });

    // Assert
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('文字列の assignee_id は 400', async () => {
    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ assignee_id: 'abc' });

    // Assert
    expect(res.status).toBe(400);
  });

  test('更新フィールドなしは 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).patch('/api/inquiries/1').send({});

    // Assert
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('更新するフィールドを指定してください');
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('存在しない ID は 404', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [] });

    // Act
    const res = await request(app).patch('/api/inquiries/999').send({ status: '完了' });

    // Assert
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: '指定された問い合わせが見つかりません' });
  });

  // --- エッジケース ---
  test('assignee_id=0 は 400（正の整数ではない）', async () => {
    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ assignee_id: 0 });

    // Assert
    expect(res.status).toBe(400);
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).patch('/api/inquiries/1').send({ status: '完了' });

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// DELETE /api/inquiries/:id
// ============================================================
describe('DELETE /api/inquiries/:id', () => {
  // --- 正常系 ---
  test('削除成功は 204（レスポンスボディなし）', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [{ id: 1 }] });

    // Act
    const res = await request(app).delete('/api/inquiries/1');

    // Assert
    expect(res.status).toBe(204);
    expect(res.body).toEqual({});
  });

  // --- 異常系 ---
  test('存在しない ID は 404', async () => {
    // Arrange
    pool.query.mockResolvedValue({ rows: [] });

    // Act
    const res = await request(app).delete('/api/inquiries/999');

    // Assert
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: '指定された問い合わせが見つかりません' });
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).delete('/api/inquiries/1');

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// GET /api/inquiries/:id/comments
// ============================================================
describe('GET /api/inquiries/:id/comments', () => {
  // --- 正常系 ---
  test('コメント一覧を返す (200)', async () => {
    // Arrange: 問い合わせ存在確認 → コメント一覧取得の順に呼ばれる
    pool.query
      .mockResolvedValueOnce({ rows: [INQUIRY] })
      .mockResolvedValueOnce({ rows: [COMMENT] });

    // Act
    const res = await request(app).get('/api/inquiries/1/comments');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual([COMMENT]);
    expect(pool.query).toHaveBeenCalledTimes(2);
  });

  test('コメントが0件のとき空配列を返す (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [INQUIRY] })
      .mockResolvedValueOnce({ rows: [] });

    // Act
    const res = await request(app).get('/api/inquiries/1/comments');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // --- 異常系 ---
  test('存在しない問い合わせは 404（コメントDBを呼ばない）', async () => {
    // Arrange
    pool.query.mockResolvedValueOnce({ rows: [] });

    // Act
    const res = await request(app).get('/api/inquiries/999/comments');

    // Assert
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: '指定された問い合わせが見つかりません' });
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).get('/api/inquiries/1/comments');

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// POST /api/inquiries/:id/comments
// ============================================================
describe('POST /api/inquiries/:id/comments', () => {
  // --- 正常系 ---
  test('コメントを追加する (201)', async () => {
    // Arrange: 問い合わせ存在確認 → コメント挿入の順に呼ばれる
    pool.query
      .mockResolvedValueOnce({ rows: [INQUIRY] })
      .mockResolvedValueOnce({ rows: [COMMENT] });

    // Act
    const res = await request(app)
      .post('/api/inquiries/1/comments')
      .send({ body: '調査を開始しました' });

    // Assert
    expect(res.status).toBe(201);
    expect(res.body).toEqual(COMMENT);
    expect(pool.query).toHaveBeenCalledTimes(2);
  });

  // --- 異常系 ---
  test('body なしは 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).post('/api/inquiries/1/comments').send({});

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'body は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('body が空白のみは 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app)
      .post('/api/inquiries/1/comments')
      .send({ body: '   ' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'body は必須です' });
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('存在しない問い合わせは 404（コメントDBを呼ばない）', async () => {
    // Arrange
    pool.query.mockResolvedValueOnce({ rows: [] });

    // Act
    const res = await request(app)
      .post('/api/inquiries/999/comments')
      .send({ body: 'コメント' });

    // Assert
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: '指定された問い合わせが見つかりません' });
    expect(pool.query).toHaveBeenCalledTimes(1);
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app)
      .post('/api/inquiries/1/comments')
      .send({ body: 'コメント' });

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});

// ============================================================
// GET /api/inquiries — キーワード検索
// ============================================================
describe('GET /api/inquiries — キーワード検索', () => {
  test('keyword で title・body を絞り込める (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ keyword: 'ログイン' });

    // Assert
    expect(res.status).toBe(200);
    const [countSql, countParams] = pool.query.mock.calls[0];
    expect(countSql).toContain('ILIKE');
    expect(countParams).toContain('%ログイン%');
  });

  test('keyword が空文字のときは無視する (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '1' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ keyword: '' });

    // Assert
    expect(res.status).toBe(200);
    const [countSql] = pool.query.mock.calls[0];
    expect(countSql).not.toContain('ILIKE');
  });
});

// ============================================================
// GET /api/inquiries — ページネーション
// ============================================================
describe('GET /api/inquiries — ページネーション', () => {
  test('ページネーション形式でレスポンスを返す (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '25' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      data:       expect.any(Array),
      total:      25,
      page:       1,
      limit:      20,
      totalPages: 2,
    });
  });

  test('page=2&limit=5 のとき正しいオフセットでクエリを送る (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '25' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ page: '2', limit: '5' });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.page).toBe(2);
    expect(res.body.limit).toBe(5);
    const [dataSql, dataParams] = pool.query.mock.calls[1];
    expect(dataSql).toContain('OFFSET');
    expect(dataParams).toContain(5);
    expect(dataParams).toContain(5);
  });

  test('page=0 は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ page: '0' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('page が負数は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ page: '-1' });

    // Assert
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('page が文字列は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ page: 'abc' });

    // Assert
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('limit=0 は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ limit: '0' });

    // Assert
    expect(res.status).toBe(400);
    expect(res.body).toHaveProperty('error');
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('limit が負数は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ limit: '-5' });

    // Assert
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('limit が文字列は 400（DBを呼ばない）', async () => {
    // Act
    const res = await request(app).get('/api/inquiries').query({ limit: 'abc' });

    // Assert
    expect(res.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  test('limit が 100 超のとき 100 にクランプして正常処理する (200)', async () => {
    // Arrange
    pool.query
      .mockResolvedValueOnce({ rows: [{ total: '5' }] })
      .mockResolvedValueOnce({ rows: [INQUIRY] });

    // Act
    const res = await request(app).get('/api/inquiries').query({ limit: '200' });

    // Assert
    expect(res.status).toBe(200);
    expect(res.body.limit).toBe(100);
  });
});

// ============================================================
// GET /api/inquiries/summary
// ============================================================
describe('GET /api/inquiries/summary', () => {
  test('ステータス別件数を返す (200)', async () => {
    // Arrange
    pool.query.mockResolvedValue({
      rows: [
        { status: '未対応', count: '5' },
        { status: '対応中', count: '3' },
        { status: '完了',   count: '10' },
      ],
    });

    // Act
    const res = await request(app).get('/api/inquiries/summary');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ '未対応': 5, '対応中': 3, '完了': 10 });
  });

  test('件数が 0 件のステータスは含まれない (200)', async () => {
    // Arrange
    pool.query.mockResolvedValue({
      rows: [
        { status: '未対応', count: '2' },
      ],
    });

    // Act
    const res = await request(app).get('/api/inquiries/summary');

    // Assert
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ '未対応': 2 });
  });

  test('DB エラーは 500', async () => {
    // Arrange
    pool.query.mockRejectedValue(new Error('DB接続エラー'));

    // Act
    const res = await request(app).get('/api/inquiries/summary');

    // Assert
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ error: 'サーバーエラーが発生しました' });
  });
});
