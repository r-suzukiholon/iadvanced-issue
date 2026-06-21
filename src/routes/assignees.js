const express = require('express');
const router  = express.Router();
const pool    = require('../db/pool');

// ----------------------------------------------------------------
// GET /api/assignees
// 担当者一覧を取得する
// ----------------------------------------------------------------
router.get('/', async (req, res) => {
  try {
    const sql = `
      SELECT id, name, created_at
      FROM assignees
      ORDER BY id ASC
    `;
    const result = await pool.query(sql);
    res.json(result.rows);
  } catch (err) {
    console.error('担当者一覧の取得に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

// ----------------------------------------------------------------
// POST /api/assignees
// 担当者を登録する（name は必須、100文字以内）
// ----------------------------------------------------------------
router.post('/', async (req, res) => {
  try {
    const { name } = req.body;

    if (!name || name.trim() === '') {
      return res.status(400).json({ error: 'name は必須です' });
    }
    if (name.length > 100) {
      return res.status(400).json({ error: 'name は 100 文字以内で入力してください' });
    }

    const sql = `
      INSERT INTO assignees (name)
      VALUES ($1)
      RETURNING id, name, created_at
    `;
    const result = await pool.query(sql, [name]);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error('担当者の登録に失敗しました:', err);
    res.status(500).json({ error: 'サーバーエラーが発生しました' });
  }
});

module.exports = router;
