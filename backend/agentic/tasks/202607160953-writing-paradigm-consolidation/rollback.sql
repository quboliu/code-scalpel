-- 202607160953-writing-paradigm-consolidation 回滚参考
-- 代码回滚：各阶段 commit 独立 revert；revert 后 AutoMigrate 重建两张空表、
-- seeder 回归重灌 2 条平台模板（内容在 git 历史，无数据损失）。
-- 0137 产物（统一范式 2 条平台章法）revert 后无需清理——合法内容资产。
-- 本文件备查阶段 B DROP 的四列恢复语句：

ALTER TABLE documents ADD COLUMN IF NOT EXISTS bound_template_version_id uuid;
CREATE INDEX IF NOT EXISTS idx_documents_bound_template_version ON documents (bound_template_version_id);
ALTER TABLE doc_creation_plans ADD COLUMN IF NOT EXISTS document_template_version_id uuid;
ALTER TABLE doc_creation_presets ADD COLUMN IF NOT EXISTS document_template_version_id uuid;
ALTER TABLE document_revisions ADD COLUMN IF NOT EXISTS document_template_version_id uuid;
