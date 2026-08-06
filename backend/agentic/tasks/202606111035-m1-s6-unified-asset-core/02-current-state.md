# 02 现状分析

## 文档信息

- Task ID: 202606111035-m1-s6-unified-asset-core
- 需求标题: M1 S6 pkg/assets 内核与谓词收敛
- 日期: 2026-06-11
- 负责人: Codex

## 1. 当前实现位置

| 文件/模块 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/access` | 旧 owner/public visible scope 与 mutate 判断 | 是，迁入 `pkg/assets` 后删除 |
| `pkg/api/forkguard` | 旧 active fork 幂等查询 | 是，迁入 `pkg/assets` 后删除 |
| `pkg/api/market` | Market 各类型 public list | 是 |
| `pkg/api/diagramset` | 图集 public/visible/mine、fork、publish/unpublish | 是 |
| `pkg/api/doccollection` | 文档 public/mine/visible、fork、publish/unpublish | 是 |
| `pkg/api/doccreation` | 创建流内模板/项目/图集/文档可见性过滤 | 是 |
| `pkg/api/diagramparadigm` | 图范式列表、详情、publish/fork | 是 |
| `pkg/composerctx` | Composer 引用解析可见性过滤 | 是 |
| `pkg/agent` | Skill 可见性与 mutate 判断 | 是 |

## 2. 当前数据流 / 调用链

```text
API / agent / composer 请求
  -> 各 service 自行拼 owner_id / visibility / published 指针谓词
  -> GORM 查询资产表
  -> fork/publish 流程局部手写 owner 校验与指针更新
```

## 3. 当前实现机制

- `pkg/api/access.VisibleScope` 仍使用旧的 `visibility IN ?` 多值接口；ADR 0019 后 visibility 已为 private/public 二元。
- `pkg/api/access.CanMutate` 仍接收 `*uuid.UUID`，保留 owner nullable 时代的语义；S1-S5 后 owner 已 NOT NULL。
- `pkg/api/forkguard.ExistingActiveForkID` 可复用，但包名位置仍在 `pkg/api` 下，不是资产内核。
- DiagramSet 自带 `publicScopeWhere`、`visibleScopeWhere`、`applyVisibleScope`，是明显第二套谓词。
- Market、doccollection、doccreation、diagramparadigm、composerctx、agent 多处直接写 `visibility = ?`、`owner_id = ? OR ...`、`published_version_id IS NOT NULL`。

## 4. 已知问题

- 谓词语义散落，后续仍可能出现 public/visible 细节不一致。
- 版本化 public 资产是否需要 published 指针非空由调用点自己记忆，容易漏。
- 旧 access/forkguard 包存在会鼓励继续复用旧轨道。

## 5. 上下游影响

- 上游依赖: GORM、`internal/models` visibility 常量。
- 下游影响: API 返回集合、agent skill 查找、composer 上下文解析、fork 幂等错误。

## 6. 现状结论

- 当前方案不满足 S6 “再也写不出第二套谓词”的目标。
- 主要缺口是缺少一个稳定的 `pkg/assets` 查询/操作内核，并且业务层仍保留裸谓词。
- 后续设计重点是将可组合 Scope 做成最小但覆盖三态：Own、Public、Visible，以及版本化 PublishedOnly 组合语义。
