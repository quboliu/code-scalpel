# 03 方案设计

## 1. 候选方案

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A | 仅迁移加列，不改服务读取 | 否决，无法解决草稿泄漏 |
| B | 加列并在公开消费路径改读发布帧，owner 编辑态保持默认帧 | 采用，符合 ADR 0019 且改动集中 |
| C | 引入完整 `pkg/assets` 内核统一 publish/scope | 暂不采用，属于 S6 范围，当前切片会扩大风险 |

## 2. 最终方案

- 迁移 step05:
  - 两表增 `published_version_id uuid`。
  - 记录迁移前 public 且 `default_version_id IS NOT NULL` 的 id 集合。
  - 回填 `published_version_id=default_version_id`。
  - public 且 `default_version_id IS NULL` 统计后收紧为 private。
  - 断言两表行数不变；迁移前 public+default 集合等于迁移后 published 指针非空集合。
  - 收敛断言 public 必须有 published 指针。
- 模型层:
  - 两个模板模型新增 `PublishedVersionID *uuid.UUID`。
  - `DefaultVersionID` 注释改为编辑态默认版本指针。
- 服务层:
  - 新增 publish/unpublish API：publish 默认冻结 `default_version_id`，unpublish 清指针。
  - 发布时若没有默认版本或指定版本不属于本模板 active 版本，返回明确错误。
  - 公开读取 helper 按调用者是否 owner 决定版本指针：owner 编辑态用 default；非 owner/public 消费用 published。
  - public 查询加 `published_version_id IS NOT NULL`，防旧残缺数据泄漏。
- 测试:
  - step05 sqlite 测试覆盖回填、空默认 public 收紧、断言失败。
  - doccreation/diagramparadigm 增「发布后编辑草稿不影响公开内容」「无版本不可发布」。
  - 修复手写 DDL/seed。

## 3. 实施切片

1. 任务文档与命令记录。
2. assetcore step05 + 测试。
3. 模型字段与 DTO 响应补 `published_version_id`。
4. diagramparadigm publish/unpublish、公开读取与测试。
5. doccreation publish/unpublish、公开读取与测试。
6. market 查询收紧。
7. 执行 build/test，写 `/tmp/m1-s4-report.md` 与交付文档。

## 4. 接口与数据结构变更

- 新列:
  - `document_templates.published_version_id uuid NULL`
  - `diagram_templates.published_version_id uuid NULL`
- 新字段:
  - `DocumentTemplate.PublishedVersionID *uuid.UUID`
  - `DiagramTemplate.PublishedVersionID *uuid.UUID`
- 新响应字段:
  - `published_version_id`
- 新动作:
  - `POST /diagram-paradigms/:id/publish`
  - `POST /diagram-paradigms/:id/unpublish`
  - `POST /doc-creation/paradigms/:id/publish`
  - `POST /doc-creation/paradigms/:id/unpublish`

## 5. 兼容性、回滚与监控

- 兼容性: 无线上用户无兼容包袱；新增 API 不破坏旧调用。旧 public 数据通过回填保持可见内容不变。
- 回滚: 代码回滚后新列可留存不用；若需数据回滚，`visibility` 已保持 public/private，`published_version_id` 可忽略。
- 监控观察点: 启动迁移错误、范式 publish/unpublish 4xx/5xx、Market 图范式数量、@ 引用解析失败数、绑定升级失败数。

## 6. 验证方案

- `go build ./...`
- `go test ./internal/bootstrap/assetcore/... ./pkg/api/diagramparadigm/... ./pkg/api/doccreation/... ./pkg/api/market/...`
