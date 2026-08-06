# 02 现状分析

## 文档信息

- Task ID: 202606240422-repo-hygiene-non-code
- 需求标题: 非代码目录与仓库卫生治理
- 日期: 2026-06-24
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 仓库根: `.gitignore`、`.env`、README、顶层目录。
- 协作档案: `agentic/tasks/`。
- 导航文档: `docs/onboarding/`、`docs/architecture/`。

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `.env` | 本地 S3 配置，当前被 Git 跟踪 | 需要从 Git index 移除 |
| `.env.example` | 配置占位模板 | 需要新增 |
| `.gitignore` | 本地文件和生成物忽略规则 | 需要收紧 |
| `docs/onboarding/repo-map.md` | 仓库目录地图 | 需要新增 |
| `agentic/tasks/` | dev-time agent 协作任务档案 | 需要保守归档 |

## 2. 当前数据流 / 调用链

```text
本地配置 / 任务档案 / 生成物
  -> Git 跟踪与 ignore 规则
  -> 人类与 dev-time agent 的仓库导航
  -> 审阅、检索、clone、上下文选择效率
```

## 3. 当前实现机制

### 3.1 功能行为

- `.gitignore` 已包含 `.env`，但 `.env` 已被 Git 跟踪，因此规则对该文件无效。
- `agentic/tasks` 顶层任务目录数为 812，`_archive` 为空。
- 顶层同时存在产品源码、dev-time agent 私有目录、产品 runtime skills、参考资料和历史档案。

### 3.2 关键逻辑

- Git 只对未跟踪文件应用 ignore；已跟踪 `.env` 必须 `git rm --cached`。
- 任务归档不能只看时间，还要看是否被仓库活文档引用。

### 3.3 已有保护/约束

- `.gitignore` 已覆盖 `.api_key`、`.env`、node_modules、`.next`、`deployments/.data*`、`runs/` 等常见本地状态。
- `AGENTS.md` 已说明 `skills/` 是产品内置 skill 注册表，不是 dev-time agent skill。

## 4. 已知问题

- `.env` 被 Git 跟踪。
- 没有 `.env.example`。
- `agentic/tasks` 远超治理阈值，且 `_archive` 未使用。
- 顶层目录语义需要集中说明。
- 部分已跟踪大文件位于任务档案中，长期会增加仓库体积。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 仓库治理、协作档案、onboarding 文档。

### 5.2 相关接口

- 无。

### 5.3 相关配置

- `.gitignore`。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- 本地 `.env` 是否仍保留在工作区。
- 历史任务是否被外部活文档引用。

### 6.2 下游影响

- 新人和 agent 的仓库导航更清晰。
- 后续代码重构能在更干净的目录语义上推进。

## 7. 现状结论

- 当前方案是否满足需求: 不满足。
- 主要缺口: 敏感配置跟踪、任务档案膨胀、目录语义不集中。
- 后续设计重点: 先做高确定性治理，再做保守归档，避免破坏产品代码。
