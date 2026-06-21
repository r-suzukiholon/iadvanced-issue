// .env ファイルの環境変数を読み込む
require('dotenv').config();

const express    = require('express');
const app        = express();

// ルートモジュールの読み込み
const inquiriesRouter = require('./routes/inquiries');
const assigneesRouter = require('./routes/assignees');

// JSON リクエストボディを解析するミドルウェア
app.use(express.json());

// 静的ファイルの配信
app.use(express.static('public'));

// ルートの登録
app.use('/api/inquiries', inquiriesRouter);
app.use('/api/assignees', assigneesRouter);

// サーバーを起動する
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`サーバーを起動しました: http://localhost:${PORT}`);
});

module.exports = app;
