# アーキテクチャ設計書

## システム構成

```
ブラウザ
  ↓ HTTP
Nginx（リバースプロキシ）
  ↓
Node.js / Express（ポート3000）
  ↓
PostgreSQL
```

- フロントエンドは Express の static で配信（public/ ディレクトリ）
- APIは /api/* のパスで受け付ける
- 本番環境は EC2 + Nginx + PM2 で運用

---

## APIエンドポイント一覧

| メソッド | パス | 概要 | 主なクエリ・ボディ |
|----------|------|------|-------------------|
| GET | /api/inquiries | 問い合わせ一覧を取得する | `status`, `assignee_id`, `keyword`, `page`, `limit` |
| POST | /api/inquiries | 新しい問い合わせを登録する | `title`（必須）, `body`（必須）, `assignee_id` |
| GET | /api/inquiries/summary | ステータス別件数を取得する | なし |
| GET | /api/inquiries/:id | 特定の問い合わせの詳細を取得する | なし |
| PATCH | /api/inquiries/:id | ステータスや担当者を更新する | `status`, `assignee_id` |
| DELETE | /api/inquiries/:id | 問い合わせを削除する | なし |
| GET | /api/inquiries/:id/comments | 対応履歴（コメント）を取得する | なし |
| POST | /api/inquiries/:id/comments | 対応コメントを追加する | `body`（必須） |
| GET | /api/assignees | 担当者一覧を取得する | なし |
| POST | /api/assignees | 担当者を新規登録する | `name`（必須） |

### GET /api/inquiries のレスポンス形式

```json
{
  "data": [...],
  "total": 42,
  "page": 1,
  "limit": 20,
  "totalPages": 3
}
```

### GET /api/inquiries/summary のレスポンス形式

```json
{
  "未対応": 5,
  "対応中": 3,
  "完了": 10
}
```

---

## DBテーブル設計

### assignees（担当者）テーブル

| カラム名 | 型 | 制約 | 説明 |
|----------|----|------|------|
| id | SERIAL | PRIMARY KEY | 自動採番のID |
| name | VARCHAR(100) | NOT NULL | 担当者の名前 |
| created_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 登録日時 |

### inquiries（問い合わせ）テーブル

| カラム名 | 型 | 制約 | 説明 |
|----------|----|------|------|
| id | SERIAL | PRIMARY KEY | 自動採番のID |
| title | VARCHAR(255) | NOT NULL | 問い合わせのタイトル |
| body | TEXT | NOT NULL | 問い合わせの本文 |
| status | VARCHAR(50) | NOT NULL, DEFAULT '未対応' | ステータス（未対応・対応中・完了） |
| assignee_id | INTEGER | REFERENCES assignees(id) ON DELETE SET NULL | 担当者のID（外部キー） |
| created_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 登録日時 |
| updated_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 更新日時 |

### comments（対応履歴）テーブル

| カラム名 | 型 | 制約 | 説明 |
|----------|----|------|------|
| id | SERIAL | PRIMARY KEY | 自動採番のID |
| inquiry_id | INTEGER | NOT NULL, REFERENCES inquiries(id) ON DELETE CASCADE | どの問い合わせへのコメントか |
| body | TEXT | NOT NULL | コメントの内容 |
| created_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 投稿日時 |

### テーブルの作成順序

外部キー制約があるため以下の順番で作成すること：

```
1. assignees
2. inquiries（assignees を参照）
3. comments（inquiries を参照）
```

---

## バリデーションルール

| 項目 | ルール |
|------|--------|
| inquiry.title | 必須・200文字以内 |
| inquiry.body | 必須・10000文字以内 |
| inquiry.status | '未対応' / '対応中' / '完了' のいずれか |
| inquiry.assignee_id | 正の整数または null |
| keyword（検索） | 200文字以内・LIKE特殊文字はエスケープ済み |
| page | 正の整数（デフォルト: 1） |
| limit | 正の整数・最大100（デフォルト: 20） |
| assignee.name | 必須・100文字以内 |

---

## 状態遷移

```
未対応 → 対応中 → 完了
              ↑______↓（再対応）
```

- 「完了」→「未対応」への遷移は不可
