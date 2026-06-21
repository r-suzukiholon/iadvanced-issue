-- テーブル名: inquiries（問い合わせ）
-- 顧客からの問い合わせ内容と対応状況を管理するテーブル
-- ※ assignees テーブルが先に作成されている必要がある

CREATE TABLE inquiries (
    -- 問い合わせの一意識別子（自動採番）
    id          SERIAL       PRIMARY KEY,

    -- 問い合わせのタイトル
    title       VARCHAR(255) NOT NULL,

    -- 問い合わせの本文
    body        TEXT         NOT NULL,

    -- 対応ステータス（'未対応' / '対応中' / '完了' のみ許可）
    status      VARCHAR(50)  NOT NULL DEFAULT '未対応'
                    CONSTRAINT inquiries_status_check
                        CHECK (status IN ('未対応', '対応中', '完了')),

    -- 担当者ID（担当者が削除された場合は NULL に設定）
    assignee_id INTEGER      REFERENCES assignees(id) ON DELETE SET NULL,

    -- レコード作成日時
    created_at  TIMESTAMP    NOT NULL DEFAULT NOW(),

    -- レコード最終更新日時
    updated_at  TIMESTAMP    NOT NULL DEFAULT NOW()
);
