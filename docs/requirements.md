# 要件定義書

## システム概要

お客さんからの問い合わせをまとめて管理するためのWebアプリ。
問い合わせが来たとき、誰が対応するか決めたり、今どんな状態なのかをチームで共有することができる。
使用者は、問い合わせを受け付ける担当者や管理者を想定している。

## 画面一覧

### 1. 問い合わせ一覧画面（index.html）
- ステータス別件数をダッシュボードカードで表示する（未対応・対応中・完了）
- 登録されている問い合わせをテーブルで表示する
- ステータス（未対応・対応中・完了）で絞り込みができる
- 担当者で絞り込みができる
- キーワードでタイトル・本文を検索できる
- ページネーション（前へ・次へ）で表示件数を制限できる（1ページ20件）
- 新しい問い合わせを登録するボタンがある
- ヘッダーから担当者管理画面に遷移できる

### 2. 問い合わせ登録画面（form.html）
- タイトル・内容・担当者などを入力して登録できる
- 登録したら一覧画面に戻る

### 3. 問い合わせ詳細画面（detail.html）
- 問い合わせの内容を全部確認できる
- ステータスを変更できる（状態遷移ルールに従ったボタンが表示される）
- 担当者を変えることができる
- 対応コメントを追加・閲覧できる
- 削除ボタンがある（確認ダイアログ付き）

### 4. 担当者管理画面（assignees.html）
- 担当者の一覧を表示する
- 名前を入力して新しい担当者を登録できる
- 登録後に一覧が自動更新される

## APIエンドポイント一覧

| メソッド | パス | 概要 |
|----------|------|------|
| GET | /api/inquiries | 問い合わせ一覧を取得する
| POST | /api/inquiries | 新しい問い合わせを登録する
| GET | /api/inquiries/:id | 特定の問い合わせの詳細を取得する
| PATCH | /api/inquiries/:id | 問い合わせのステータスや担当者を更新する
| DELETE | /api/inquiries/:id | 問い合わせを削除する
| GET | /api/inquiries/:id/comments | 対応履歴（コメント）を取得する
| POST | /api/inquiries/:id/comments | 対応コメントを追加する
| GET | /api/assignees | 担当者一覧を取得する

## DBテーブル設計

### inquiries（問い合わせ）テーブル

| カラム名 | 型 | 制約 | 説明 |
|----------|----|------|------|
| id | SERIAL | PRIMARY KEY | 自動採番のID |
| title | VARCHAR(255) | NOT NULL | 問い合わせのタイトル |
| body | TEXT | NOT NULL | 問い合わせの本文 |
| status | VARCHAR(50) | NOT NULL, DEFAULT '未対応' | ステータス |
| assignee_id | INTEGER | REFERENCES assignees(id) | 担当者のID（外部キー） |
| created_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 登録日時 |
| updated_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 更新日時 |

### assignees（担当者）テーブル

| カラム名 | 型 | 制約 | 説明 |
|----------|----|------|------|
| id | SERIAL | PRIMARY KEY | 自動採番のID |
| name | VARCHAR(100) | NOT NULL | 担当者の名前 |
| created_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 登録日時 |

### comments（対応履歴）テーブル

| カラム名 | 型 | 制約 | 説明 |
|----------|----|------|------|
| id | SERIAL | PRIMARY KEY | 自動採番のID |
| inquiry_id | INTEGER | NOT NULL, REFERENCES inquiries(id) | どの問い合わせに対するコメントか |
| body | TEXT | NOT NULL | コメントの内容 |
| created_at | TIMESTAMP | NOT NULL, DEFAULT NOW() | 投稿日時 |

---

## 状態遷移

問い合わせのステータスは以下のように変化する。

```
未対応 → 対応中 → 完了
```

- 最初に問い合わせを登録したとき、ステータスは自動で「未対応」になる
- 担当者がアサインされたら「対応中」に変更する
- 問題が解決したら「完了」に変更する
- 「完了」から「対応中」に戻すこともできます（再対応が必要なときのため）
- 「完了」から「未対応」に戻すことは想定していない
