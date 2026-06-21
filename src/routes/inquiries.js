const express = require('express');
const router  = express.Router();
const pool    = require('../db/pool');

// 有効なステータス値
const VALID_STATUSES = ['未対応', '対応中', '完了'];

// title・body・keyword の最大長
const TITLE_MAX_LENGTH   = 200;
const BODY_MAX_LENGTH    = 10000;
const KEYWORD_MAX_LENGTH = 200;

// assignee_id が正の整数か検証するヘルパー
function isPositiveInteger(value) {
  const num = Number(value);
  return Number.isInteger(num) && num > 0;
}

// ----------------------------------------------------------------
// GET /api/inquiries
// 問い合わせ一覧を取得する（status・assignee_id・keyword でフィルタリング可能、ページネーション対応）
// ----------------------------------------------------------------
router.get('/', async (req, res) => {
  try {
    const { status, assignee_id, keyword, page: pageParam, limit: limitParam } = req.query;

    // ページネーションパラメータの処理
    const page  = pageParam  !== undefined ? pageParam  : '1';
    const limit = limitParam !== undefined ? limitParam : '20';

    if (!isPositiveInteger(page)) {
      return res.status(400).json({ error: 'page は正の整数を指定してください' });
    }
    if (!isPositiveInteger(limit)) {
      return res.status(400).json({ error: 'limit は正の整数を指定してください' });
    }

    const pageNum  = Number(page);
    const limitNum = Math.min(Number(limit), 100);
    const offset   = (pageNum - 1) * limitNum;

    const conditions = [];
    const params     = [];

    // クエリパラメータに応じて絞り込み条件を構築する
    if (status) {
      if (!VALID_STATUSES.includes(status)) {
        return res.status(400).json({
          error: `status は '未対応', '対応中', '完了' のいずれかを指定してください`,
        });
      }
      params.push(status);
      conditions.push(`status = $${params.length}`);
    }
    if (assignee_id) {
      if (!isPositiveInteger(assignee_id)) {
        return res.status(400).json({ error: 'assignee_id は正の整数を指定してください' });
      }
      params.push(Number(assignee_id));
      conditions.push(`assignee_id = $${params.length}`);
    }
    if (keyword && keyword.trim() !== '') {
      if (keyword.length > KEYWORD_MAX_LENGTH) {
        return res.status(400).json({ error: `keyword は ${KEYWORD_MAX_LENGTH} 文字以内で指定してください` });
      }
      const escaped = keyword.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_');
      params.push(`%${escaped}%`);
      conditions.push(`(title ILIKE $${params.length} OR body ILIKE $${params.length})`);
    }

    const whereClause = conditions.length > 0
      ? `WHERE ${conditions.join(' AND ')}`
      : '';

    const countParams = [...params];
    const countSql = `
      SELECT COUNT(*) AS total
      FROM inquiries
      ${whereClause}
    `;
    const countResult = await pool.query(countSql, countParams);
    const total       = parseInt(countResult.rows[0].total, 10);

    const queryParams = [...params, limitNum, offset];
    const sql = `
      SELECT id, title, body, status, assignee_id, created_at, updated_at
      FROM inquiries
      ${whereClause}
      ORDER BY created_at DESC
      LIMIT $${queryParams.length - 1} OFFSET $${queryParams.length}
    `;

    const result = await pool.query(sql, queryParams);

    res.json({
      data:       result.rows,
      total,
      page:       pageNum,
      limit:      limitNum,
      totalPages: Math.ceil(total / limitNum),
    });
  } catch (err) {
    console.error('問い合わせ一覧の取得に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// POST /api/inquiries
// 新規問い合わせを登録する（title・body は必須）
// ----------------------------------------------------------------
router.post('/', async (req, res) => {
  try {
    const { title, body, assignee_id } = req.body;

    // バリデーション：title は必須
    if (!title || title.trim() === '') {
      return res.status(400).json({ error: 'title は必須です' });
    }
    // バリデーション：title の長さ上限
    if (title.length > TITLE_MAX_LENGTH) {
      return res.status(400).json({ error: `title は ${TITLE_MAX_LENGTH} 文字以内で入力してください` });
    }

    // バリデーション：body は必須
    if (!body || body.trim() === '') {
      return res.status(400).json({ error: 'body は必須です' });
    }
    // バリデーション：body の長さ上限
    if (body.length > BODY_MAX_LENGTH) {
      return res.status(400).json({ error: `body は ${BODY_MAX_LENGTH} 文字以内で入力してください` });
    }

    // バリデーション：assignee_id が指定されている場合は正の整数であること
    if (assignee_id !== undefined && assignee_id !== null && assignee_id !== '') {
      if (!isPositiveInteger(assignee_id)) {
        return res.status(400).json({ error: 'assignee_id は正の整数を指定してください' });
      }
    }

    const sql = `
      INSERT INTO inquiries (title, body, assignee_id)
      VALUES ($1, $2, $3)
      RETURNING id, title, body, status, assignee_id, created_at, updated_at
    `;
    const result = await pool.query(sql, [title, body, assignee_id ? Number(assignee_id) : null]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('問い合わせの登録に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// GET /api/inquiries/summary
// ステータス別の件数集計を返す
// ----------------------------------------------------------------
router.get('/summary', async (req, res) => {
  try {
    const sql = `SELECT status, COUNT(*) AS count FROM inquiries GROUP BY status`;
    const result = await pool.query(sql);

    const summary = {};
    for (const row of result.rows) {
      summary[row.status] = parseInt(row.count, 10);
    }

    res.json(summary);
  } catch (err) {
    console.error('ステータス集計の取得に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// GET /api/inquiries/:id
// 指定IDの問い合わせ詳細を取得する（存在しない場合は 404）
// ----------------------------------------------------------------
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const sql = `
      SELECT id, title, body, status, assignee_id, created_at, updated_at
      FROM inquiries
      WHERE id = $1
    `;
    const result = await pool.query(sql, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '指定された問い合わせが見つかりません' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('問い合わせ詳細の取得に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// PATCH /api/inquiries/:id
// ステータスまたは担当者を更新する（存在しない場合は 404）
// ----------------------------------------------------------------
router.patch('/:id', async (req, res) => {
  try {
    const { id }          = req.params;
    const { status, assignee_id } = req.body;

    // バリデーション：status が指定されている場合は許可値を確認する
    if (status !== undefined && !VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        error: `status は '未対応', '対応中', '完了' のいずれかを指定してください`,
      });
    }

    // バリデーション：assignee_id が指定されている場合は正の整数または null であること
    if (assignee_id !== undefined && assignee_id !== null) {
      if (!isPositiveInteger(assignee_id)) {
        return res.status(400).json({ error: 'assignee_id は正の整数を指定してください' });
      }
    }

    // 更新するカラムを動的に構築する
    const setClauses = [];
    const params     = [];

    if (status !== undefined) {
      params.push(status);
      setClauses.push(`status = $${params.length}`);
    }
    if (assignee_id !== undefined) {
      params.push(assignee_id !== null ? Number(assignee_id) : null);
      setClauses.push(`assignee_id = $${params.length}`);
    }

    // 更新対象のフィールドが指定されていない場合
    if (setClauses.length === 0) {
      return res.status(400).json({ error: '更新するフィールドを指定してください（status または assignee_id）' });
    }

    // updated_at を現在時刻に更新する
    setClauses.push(`updated_at = NOW()`);

    params.push(id);
    const sql = `
      UPDATE inquiries
      SET ${setClauses.join(', ')}
      WHERE id = $${params.length}
      RETURNING id, title, body, status, assignee_id, created_at, updated_at
    `;
    const result = await pool.query(sql, params);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '指定された問い合わせが見つかりません' });
    }

    res.json(result.rows[0]);
  } catch (err) {
    console.error('問い合わせの更新に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// DELETE /api/inquiries/:id
// 指定IDの問い合わせを削除する（存在しない場合は 404）
// ----------------------------------------------------------------
router.delete('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const sql = `
      DELETE FROM inquiries
      WHERE id = $1
      RETURNING id
    `;
    const result = await pool.query(sql, [id]);

    if (result.rows.length === 0) {
      return res.status(404).json({ error: '指定された問い合わせが見つかりません' });
    }

    res.status(204).send();
  } catch (err) {
    console.error('問い合わせの削除に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// GET /api/inquiries/:id/comments
// 指定IDの問い合わせに紐付くコメント一覧を取得する
// ----------------------------------------------------------------
router.get('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;

    // 問い合わせの存在確認
    const inquiryResult = await pool.query(
      'SELECT id FROM inquiries WHERE id = $1',
      [id]
    );
    if (inquiryResult.rows.length === 0) {
      return res.status(404).json({ error: '指定された問い合わせが見つかりません' });
    }

    const sql = `
      SELECT id, inquiry_id, body, created_at
      FROM comments
      WHERE inquiry_id = $1
      ORDER BY created_at ASC
    `;
    const result = await pool.query(sql, [id]);
    res.json(result.rows);
  } catch (err) {
    console.error('コメント一覧の取得に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// POST /api/inquiries/:id/comments
// 指定IDの問い合わせにコメントを追加する（body は必須）
// ----------------------------------------------------------------
router.post('/:id/comments', async (req, res) => {
  try {
    const { id }   = req.params;
    const { body } = req.body;

    // バリデーション：body は必須
    if (!body || body.trim() === '') {
      return res.status(400).json({ error: 'body は必須です' });
    }

    // 問い合わせの存在確認
    const inquiryResult = await pool.query(
      'SELECT id FROM inquiries WHERE id = $1',
      [id]
    );
    if (inquiryResult.rows.length === 0) {
      return res.status(404).json({ error: '指定された問い合わせが見つかりません' });
    }

    const sql = `
      INSERT INTO comments (inquiry_id, body)
      VALUES ($1, $2)
      RETURNING id, inquiry_id, body, created_at
    `;
    const result = await pool.query(sql, [id, body]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('コメントの追加に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

module.exports = router;
