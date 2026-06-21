-- テーブル名: comments（対応履歴）
-- 問い合わせに対するコメント（対応履歴）を管理するテーブル
-- ※ inquiries テーブルが先に作成されている必要がある

CREATE TABLE comments (
    -- コメントの一意識別子（自動採番）
    id         SERIAL    PRIMARY KEY,

    -- 紐付く問い合わせID（問い合わせが削除された場合はコメントも一括削除）
    inquiry_id INTEGER   NOT NULL REFERENCES inquiries(id) ON DELETE CASCADE,

    -- コメントの本文
    body       TEXT      NOT NULL,

    -- レコード作成日時
    created_at TIMESTAMP NOT NULL DEFAULT NOW()
);
