// .env ファイルの環境変数を読み込む
require('dotenv').config();

const { Pool } = require('pg');

// PostgreSQL 接続プールの設定
const pool = new Pool({
  host:     process.env.DB_HOST,
  port:     Number(process.env.DB_PORT),
  database: process.env.DB_NAME,
  user:     process.env.DB_USER,
  password: process.env.DB_PASSWORD,
});

module.exports = pool;
