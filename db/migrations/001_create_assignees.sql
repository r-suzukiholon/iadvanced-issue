-- テーブル名: assignees（担当者）
-- 問い合わせの担当者情報を管理するテーブル

CREATE TABLE assignees (
    -- 担当者の一意識別子（自動採番）
    id         SERIAL       PRIMARY KEY,

    -- 担当者の氏名
    name       VARCHAR(100) NOT NULL,

    -- レコード作成日時
    created_at TIMESTAMP    NOT NULL DEFAULT NOW()
);
