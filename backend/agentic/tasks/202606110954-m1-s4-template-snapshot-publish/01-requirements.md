# 01 需求分析

## 文档信息

- Task ID: 202606110954-m1-s4-template-snapshot-publish
- 需求标题: M1 S4 范式快照发布
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: ADR 0019 第三章语义铁律、第四章迁移步骤 5

## 1. 需求背景

DocumentTemplate（写作范式）与 DiagramTemplate（图范式）当前以 `visibility='public'` 直接暴露 `default_version_id`/latest 内容。范式发布后继续编辑默认版本，会立即影响 Market、@ 引用、绑定和 fork 等消费者，违反 ADR 0019「版本化资产 public 必须伴随冻结帧」的语义铁律。

## 2. 目标与非目标

### 2.1 目标

- 为 `document_templates` 与 `diagram_templates` 增加 nullable `published_version_id`。
- 迁移时将现有 public 且有 `default_version_id` 的范式回填到 `published_version_id`，保持既有公开内容；public 但无默认版本的残缺数据收紧为 private。
- 模型层区分编辑态 `default_version_id` 与发布态 `published_version_id`。
- publish/unpublish 写路径同步维护 `visibility` 与 `published_version_id`，并 fail-closed 阻止 public 空指针。
- 非 owner 的公开消费读取发布帧，owner 编辑态读取继续使用默认版本。
- 增加迁移与服务层测试，禁止 `t.Skip` 或删除测试。

### 2.2 非目标

- 不做 S5 fork 字段统一、更名或血缘模型重构。
- 不改 `pkg/agent/session.go`、`internal/models/routine.go`、`pkg/api/diagramset`。
- 不引入 `pkg/assets` 大范围谓词收敛，留给 S6。
- 不跑 git/docker 命令。

## 3. 用户故事

1. 作为范式作者，我希望发布后继续编辑草稿不会影响公开消费者，以便半成品不会泄漏到社区。
2. 作为社区使用者，我希望 Market、@ 引用、绑定和 fork 读取稳定的发布帧，以便公开范式内容可复现。
3. 作为系统维护者，我希望 public 范式没有发布版本时启动迁移和发布动作都 fail-closed，以便数据残缺不会继续对外暴露。

## 4. 输入与输出

- 输入: 现有 `document_templates`、`diagram_templates`、各自 version 表；用户对范式 publish/unpublish/default/version 的请求。
- 输出: 新列 `published_version_id`、收紧后的 visibility、服务层公开读取结果、错误响应与测试结果。

## 5. 影响范围

- 数据/存储: `document_templates.published_version_id`、`diagram_templates.published_version_id`。
- 模型: `internal/models/doc_creation.go`、`internal/models/diagram_template.go`。
- 服务: `pkg/api/doccreation` 范式路径、`pkg/api/diagramparadigm` 范式与绑定路径、`pkg/api/market/service.go` 图范式 Market 列表。
- 测试: `internal/bootstrap/assetcore`、`pkg/api/doccreation`、`pkg/api/diagramparadigm`、`pkg/api/market`。

## 6. 约束条件

- 技术约束: SQLite 测试保留启动期 DDL 关闭惯例，迁移函数支持 `applyFinalDDL=false`。
- 兼容性约束: 无线上用户无兼容包袱，但需对等断言保证现有公开集合忠实迁移。
- 安全/权限约束: public 且 `published_version_id` 为空一律视为不可公开，发布时返回明确错误。
- 工具约束: 不执行 git/docker 命令。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 漏改公开读取路径 | 草稿继续泄漏 | 中 | grep 全量定位，报告列消费侧对照表 |
| 旧测试手写表缺少新列 | 测试失败或语义不完整 | 高 | 更新受影响测试 DDL 与 seed |
| public 空指针存量数据 | 公开残缺数据继续暴露 | 中 | 迁移统计并置 private，服务层发布守护 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 迁移 step05 | 两表增列、行数不变、公开集合对等、空默认 public 收紧 private | 3 |
| AC-2 | 模型字段 | 两个 template 模型含 `PublishedVersionID *uuid.UUID`，注释明确编辑态/发布态分离 | 1 |
| AC-3 | 写路径 | publish 设置 public + published 指针；unpublish 设置 private + 清指针；无版本不可发布 | 1,3 |
| AC-4 | 读路径 | 非 owner 公开消费读发布帧；owner 编辑态仍读默认版本 | 1,2 |
| AC-5 | 验证 | `go build ./...` 与指定包 `go test` 实际执行 | 1,2,3 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已指定足迹边界和验证命令。
- 是否存在阻塞: 无。
