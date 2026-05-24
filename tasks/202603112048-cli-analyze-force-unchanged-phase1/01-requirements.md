# 202603112048-cli-analyze-force-unchanged-phase1 需求分析

## 需求背景

当前平台 CLI 的 `projects analyze` 命令在项目源码未变化时，会直接把后端返回的 `409 Source archive unchanged` 暴露给用户。后端实际上已经支持通过 `force=true` 跳过该保护并重新创建分析任务，但 CLI 尚未提供对应参数，也没有给出清晰可操作的提示。

用户要求补齐这部分能力。

## 目标与非目标

### 目标

- 为平台 CLI 的 `projects analyze` 增加显式的 `--force` 能力
- 在未使用 `--force` 且遇到 `source_unchanged` 冲突时，返回更明确的 CLI 提示
- 保持现有 `projects analyze --wait`、`--poll-interval`、`--json` 等行为不回退

### 非目标

- 不重构后端分析任务模型
- 不修改 unchanged-source 的核心后端判断逻辑
- 不扩展到其他 CLI 命令的冲突处理

## 输入输出

### 输入

- 平台 CLI 命令：`code-scalpel projects analyze <project-id> --language <lang>`
- 后端分析接口：`POST /api/v1/projects/:id/analyze`
- 后端在 `source_unchanged` 场景下返回的 `409` 冲突响应

### 输出

- CLI 支持 `--force`
- CLI 在 `source_unchanged` 冲突时给出明确提示
- 使用 `--force` 时可成功重新触发分析

## 影响范围

- `cmd/cli/platform.go`
- 可能涉及 CLI 通用 API 错误解析逻辑
- CLI 文档
- 本次变更文档

## 约束条件

- 必须优先复用现有后端 `Force` 字段能力
- 不得引入与本需求无关的 CLI 架构重写
- 需要给出真实运行验证证据

## 风险点

- 若 CLI 只加 `--force` 不改善提示，用户体验提升有限
- 若错误解析改动过宽，可能影响其他命令的错误输出
- 强制重跑分析可能造成额外资源消耗，但这属于用户显式选择

## 验收标准

1. `projects analyze` 支持 `--force` 参数。
2. 未使用 `--force` 且命中 unchanged-source 时，CLI 返回明确、可操作的提示。
3. 使用 `--force` 能成功重新创建分析任务。
4. 现有 `--wait`、`--poll-interval`、`--json` 行为不回退。
5. CLI 文档和验证文档已更新。
