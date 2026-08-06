# 01 需求分析

## 文档信息

- Task ID: 202606110931-m1-s3-diagramset-visibility
- 需求标题: M1 S3 DiagramSet 可见性重建
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: ADR 0019「统一资产内核」迁移步骤 4；执行单 `202606110845-m1-asset-core-adr`

## 1. 需求背景

### 1.1 业务背景

M1「统一资产内核」要求所有资产使用同构的 owner / visibility / publish 语义。DiagramSet 目前仍用 `source_kind` 与 `published_version_no` 共同推断公开性，和 Project、Skill、范式等资产的 `visibility='public'` 语义不一致。

### 1.2 触发原因

S1 已完成平台账户与 `owner_id NOT NULL` 收敛，本切片需要执行 ADR 0019 第四章迁移步骤 4：为 `diagram_sets` 引入 `visibility` 与 `published_version_id`，删除旧的 `published_version_no`。

### 1.3 当前痛点

- `source_kind='builtin'` 被业务代码当成公开性谓词，违背「source_kind 仅为来源标记」的目标语义。
- `published_version_no` 只保存版本号，发布帧不是稳定 uuid 指针，后续统一发布内核无法复用。
- Market、DiagramSet 列表、fork、版本读取和快照回填各自手写旧谓词，容易产生行为漂移。

## 2. 目标与非目标

### 2.1 目标

- 增加 assetcore step04，事务内完成 `diagram_sets` 可见性与发布指针迁移，并提供对等断言。
- 模型层改为 `Visibility` 与 `PublishedVersionID`，删除 `PublishedVersionNo`。
- DiagramSet 与 Market 中 diagram 相关公开/发布谓词改用 `visibility` 与 `published_version_id`。
- 保持既有用户可见行为：builtin 与已发布图集仍公开，私有草稿仍只 owner 可见。
- 修复受影响测试，并新增 step04 sqlite 回填/断言测试。

### 2.2 非目标

- 不改 document / doccollection / doccreation 侧实现。
- 不引入 `pkg/assets` 通用内核；该收敛属于后续 S6。
- 不改 router、前端或非 diagram 的 Market 谓词。
- 不保留 `published_version_no` 兼容垫片。

## 3. 用户故事（User Stories）

1. 作为社区浏览用户，我希望 Market 和公开图集页仍能看到 builtin 与用户已发布图集，以便继续复用公共图集。
2. 作为图集作者，我希望未发布草稿只对自己可见，以便草稿不会泄漏到公共入口。
3. 作为图集作者，我希望发布与撤回更新明确的发布快照指针，以便 public 读到冻结帧而非编辑中的草稿。
4. 作为维护者，我希望迁移能对等验证旧公开集合与新公开集合一致，以便启动期 fail-closed 地暴露数据问题。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 本切片交付要求与足迹边界。
- 系统输入: 现有 `diagram_sets`、`diagram_set_versions`、服务层查询与测试。
- 依赖输入: ADR 0019 第三章语义铁律、第四章迁移步骤 4；S1 assetcore 迁移框架。

### 4.2 输出

- 页面/接口输出: DiagramSet 与 Market API 行为保持；DTO 暴露新的 `visibility` / `published_version_id`。
- 数据输出: `diagram_sets.visibility` 非空；`diagram_sets.published_version_id` 指向发布版本行；旧列删除。
- 日志/指标输出: 无新增运行时指标；迁移失败通过启动错误 fail-closed。

## 5. 影响范围

### 5.1 涉及模块

- `internal/bootstrap/assetcore`
- `internal/models/diagram_set.go`
- `pkg/api/diagramset`
- `pkg/api/market/service.go`

### 5.2 涉及接口

- DiagramSet 列表、详情、搜索、版本、发布、撤回、fork。
- Market diagram 资产聚合。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- `diagram_sets` 表新增 `visibility varchar(16)`、`published_version_id uuid`，删除 `published_version_no`。
- `published_version_id` 回填自 `diagram_set_versions(id)`。

### 5.5 涉及部署/运维

- 启动期 assetcore step04 迁移。P 级变更上线前仍需按 ADR 要求备份生产库；本任务不运行 docker/git。

## 6. 约束条件

- 技术约束: 不做兼容垫片；DDL 可保持 PostgreSQL 启动期语句；sqlite 测试覆盖回填与断言逻辑。
- 时间约束: 本切片独立闭环。
- 兼容性约束: 无线上用户包袱，但功能零丢失、行为保持。
- 安全/权限约束: fail-closed；禁止 `t.Skip` 和删除测试。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 旧发布版本号无法映射到版本行 | 已发布图集缺少发布指针，公开快照不可读 | 中 | 迁移断言 `published_version_id` 非空数量必须等于迁移前发布号非空数量 |
| 公开谓词漏改 | builtin 或已发布图集从公共入口消失 | 中 | grep 残留并跑 diagramset / market 测试 |
| `source_kind` 误作可见性 | 语义继续分裂 | 中 | 仅保留 read-only / 展示 / 过滤来源用途，公开性统一看 `visibility` |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | step04 迁移完整 | 回填 visibility、published_version_id，删除旧列，断言行数/公开集合/发布指针数量 | 4 |
| AC-2 | 模型字段收敛 | Go 代码零 `PublishedVersionNo` / `published_version_no` 命中 | 3 |
| AC-3 | 服务谓词收敛 | diagramset / market 的 diagram 公开性不再依赖 `source_kind` | 1,2 |
| AC-4 | 行为保持 | 指定 build/test/grep 全部通过 | 1,2,3,4 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无。
- 是否存在阻塞: 暂无。
