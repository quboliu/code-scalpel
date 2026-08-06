-- 202607160307-diagram-paradigm-consolidation 回滚参考
-- 代码回滚：git revert 本任务 commit 后，AutoMigrate 会自动重建
-- diagram_templates / diagram_template_versions（生产表本就 0 行，无数据回填需求）。
-- 本文件仅备查 S3 阶段 DROP 的 diagram_sets 四列的恢复语句（模型回滚后 AutoMigrate 亦会自动补列）。

ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_diagram_template_version_id uuid;
CREATE INDEX IF NOT EXISTS idx_diagram_sets_bound_paradigm_version ON diagram_sets (bound_diagram_template_version_id);
ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_paradigm_body_snapshot text;
ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_paradigm_snapshot_engine varchar(32);
ALTER TABLE diagram_sets ADD COLUMN IF NOT EXISTS bound_paradigm_snapshot_version_no integer;

-- 旧表结构（备查；正常回滚路径走 AutoMigrate，不手工执行）：
-- diagram_templates(id, slug unique, name, description, engine, owner_id, visibility,
--   default_version_id, published_version_id, forked_from_id, status, created_at, updated_at)
-- diagram_template_versions(id, template_id+version_no 联合唯一, body_markdown,
--   schema_version, paradigm_json, sample_context, status, created_by, created_at)
