# 03 方案设计

## 候选方案

### 方案 A：只手工更新当前 10 条坏数据

能立刻恢复页面，但不能防止清库重建或后续 seed 再写坏数据。否决。

### 方案 B：详情鉴权回退为 collection owner 可读

能让当前页面打开，但违背 ADR 0019「Document owner 直挂」，也会让鉴权谓词重新分裂。否决。

### 方案 C：建立 Document 资产不变量

同时修复创建入口、历史数据、模型 guard 和数据库约束。采用。

## 最终设计

1. `models.Document.BeforeCreate`
   - `OwnerID == uuid.Nil` 直接报错。
   - 空 `Visibility` 默认补 `private`。
   - 非 `private/public` visibility 报错。

2. markdown seed
   - `upsertMarkdownDoc` 显式写入 `OwnerID: createdBy`。
   - 显式写入 `Visibility: private`。

3. assetcore 迁移
   - 修改 step03：将零 UUID 与 `NULL` 一起视作缺 owner。
   - 新增 step08：对已经部署过的数据库执行一次 Document 资产不变量修复。
   - 修复规则：
     - `owner_id IS NULL OR owner_id = zero UUID` 时，用 collection owner 回填，collection 缺失则 fallback `created_by`。
     - 非法 visibility 按发布快照推导。
     - `public` 但无 `published_revision_id` 的旧行降级为 `private`。
   - Postgres 增加 CHECK 约束：
     - `owner_id` 非零 UUID。
     - `visibility IN ('private','public')`。
     - `visibility='public'` 必须有 `published_revision_id`。

4. 回归测试
   - 模型 guard。
   - assetcore step08 修复与 fail-closed。
   - markdown seed 写入 owner/visibility。

## 兼容性

正常业务创建路径已经显式传 `OwnerID`，模型 guard 不应影响正常创建。历史坏数据由 step08 修复后再安装约束。

## 回滚方案

- 代码回滚：撤回本任务新增模型 guard、step08、seed 字段。
- 数据库回滚：如约束造成紧急阻断，可手动删除三条约束：
  - `ck_documents_owner_id_nonzero`
  - `ck_documents_visibility_values`
  - `ck_documents_public_requires_revision`
- 数据值回滚通常不需要；owner 从 collection owner 回填是 ADR 0019 既定迁移语义。

## 灰度与发布建议

当前是本地独立部署环境，直接重建 server 并让启动迁移执行即可。生产环境应先在备份库跑 step08，确认坏行数和约束安装结果，再滚动启动 server。

## 监控观察点

- server 启动日志是否出现 assetcore step08 错误。
- `/api/v1/documents/:id` 404 比例。
- `/doc-collections/:id` 前端「文档未找到」出现率。
- Postgres 约束违反错误是否出现。

