-- 范式双链 S1 + 自动抽取 S2a 回滚脚本。
-- 只能在新路由与抽取 dispatcher 已下线、四张新表数据已备份
-- 且明确同意丢弃时由人工执行。
-- 本脚本不影响旧 document_templates / diagram_templates 表。

BEGIN;

DROP TABLE IF EXISTS paradigm_extraction_jobs;
DROP TABLE IF EXISTS paradigm_asset_links;
DROP TABLE IF EXISTS paradigm_versions;
DROP TABLE IF EXISTS paradigms;

-- 表被删除后必须同步撤销 ledger 记录；否则未来再部署 S1 / S2a 代码时
-- 0134 / 0135 会被误判为已应用，AutoMigrate 不会重建四表。
DELETE FROM schema_migrations
WHERE id IN ('0134_paradigm_bilink_tables', '0135_paradigm_extraction_jobs');

COMMIT;
