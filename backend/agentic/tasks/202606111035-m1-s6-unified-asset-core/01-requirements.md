# 01 需求分析

## 文档信息

- Task ID: 202606111035-m1-s6-unified-asset-core
- 需求标题: M1 S6 pkg/assets 内核与谓词收敛
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: docs/adr/0019-unified-asset-core.md 第三章第 3 节

## 1. 需求背景

ADR 0019 S1-S5 已把资产表结构收敛到统一三件套，但 service 层仍散落 owner / visibility / publish / fork 谓词与流程。若继续允许各模块手写谓词，后续仍可能写出第二套语义，统一资产内核只完成了数据层，未完成代码层闭环。

## 2. 目标与非目标

### 2.1 目标

- 新增 `pkg/assets`，提供统一 `Scope`、`ForkGuard`、`PublishPointer`、`CanMutate`。
- 将指定业务模块的 public / own / visible 查询谓词改为 `pkg/assets` 调用。
- 删除旧 `pkg/api/access` 与 `pkg/api/forkguard` 双轨，调用方全部改 import。
- 保持所有对外行为不变，不改现有断言放水。
- 用 grep 核对业务代码裸谓词残留，并对无法收敛项说明原因。

### 2.2 非目标

- 不改数据库迁移与 `internal/bootstrap/assetcore`。
- 不改前端。
- 不跑 git / docker。
- 不改变接口响应、权限语义、排序分页语义。

## 3. 用户故事

1. 作为资产服务维护者，我希望 owner / public / visible 谓词只从一个内核生成，以便后续新增资产类型时不会复制第二套权限语义。
2. 作为最终用户，我希望 Market、资产列表、引用解析、fork/publish 行为保持不变，以便本切片是纯内部重构。
3. 作为代码审阅者，我希望旧 access/forkguard 被删除或并入，以便仓库没有双轨实现。
4. 作为后续切片执行者，我希望残留裸谓词有清单与理由，以便区分业务特例和漏改。

## 4. 输入与输出

### 4.1 输入

- 用户输入: M1 S6 收官切片要求与交付物。
- 系统输入: ADR 0019 第三章第 3 节、S1-S5 后当前代码。
- 依赖输入: 既有 Go 测试作为行为契约。

### 4.2 输出

- 代码输出: `pkg/assets` 新包与消费点 import/谓词收敛。
- 文档输出: 本任务 5 份任务文档、`commands.md`、`/tmp/m1-s6-report.md`。
- 验证输出: `go build ./...`、`go test ./...`、裸谓词 grep 清单。

## 5. 影响范围

- 涉及模块: `pkg/api/market`、`pkg/api/diagramset`、`pkg/api/doccollection`、`pkg/api/doccreation`、`pkg/api/diagramparadigm`、`pkg/composerctx`、`pkg/agent`、旧 `pkg/api/access`、旧 `pkg/api/forkguard`。
- 涉及接口: 无对外 API 契约变更。
- 涉及配置: 无。
- 涉及数据/存储: 无 schema 或迁移变更。
- 涉及部署/运维: 无。

## 6. 约束条件

- 技术约束: 输出为 GORM 可组合条件；表名/列名可参数化；版本化资产可加 published 指针非空。
- 兼容性约束: 现有行为逐字节保持，不改测试断言。
- 安全/权限约束: 不能放宽 owner-only mutate、public read、visible read。
- 执行约束: GOCACHE 使用 `/tmp`；不跑 git/docker；禁止 `t.Skip`。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 谓词括号或参数顺序变化 | 查询结果扩大或缩小 | 中 | 为 Scope 写 SQL dry-run 单测，全量测试兜底 |
| PublishedOnly 误用于 owner 分支 | owner 草稿不可见 | 中 | `Visible().PublishedOnly()` 语义设计为 own 分支不过滤 published，public 分支过滤 published |
| 强行抽象 publish 流程 | 类型特有 revision/version 行为被扭曲 | 中 | 只抽共同骨架；差异通过回调注入；不适合的保留类型内实现但谓词走 Scope |
| 删除旧包漏改 import | 编译失败 | 低 | `go build ./...` 必跑 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | `pkg/assets` API 落地 | Scope、ForkGuard、PublishPointer、CanMutate 有单测覆盖 | 1,3 |
| AC-2 | 指定消费点收敛 | 指定模块不再 import 旧 access/forkguard，核心可见性谓词走 `pkg/assets` | 1,3 |
| AC-3 | 行为不变 | `go build ./...` 与 `go test ./...` 通过 | 2 |
| AC-4 | 裸谓词清单 | `/tmp/m1-s6-report.md` 写明残留与理由 | 4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无，用户已给定实施边界。
- 是否存在阻塞: 暂无。
