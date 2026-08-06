# 方案设计

## 最终方案

按 ADR 0019 步骤 3 直接迁移到目标形态：

- `documents.owner_id uuid` 与 `documents.visibility varchar(16)` 先增列，回填后再加 NOT NULL。
- `owner_id` 回填优先使用所属 collection owner，collection 缺失时 fallback `created_by`。
- `visibility` 回填由 `published_revision_id IS NOT NULL` 推导，公开集合通过迁移前后 id 集合断言兜底。
- 删除 `document_collections.visibility`。

## 代码切片

1. assetcore step03：实现迁移、行数断言、公开 id 集合断言、sqlite 可测回填助手。
2. models：Document 增加 owner/visibility；DocumentCollection 删除 visibility。
3. doccollection：新建、fork、space promote、发布/下架、owner/readable 查询改用 `documents.owner_id`。
4. doccreation：新建、fork draft、source documents、paradigm bound documents、proposal 查询改用 `documents.owner_id`。
5. 测试：更新手写 DDL 与 seed，增加 step03 回填/断言测试。

## 回滚

P 级迁移依赖启动事务 fail-closed。若 step03 失败，该步骤事务回滚，服务启动中止；正式回滚依赖部署前数据库备份。
