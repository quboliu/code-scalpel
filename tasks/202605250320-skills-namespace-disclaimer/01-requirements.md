# 需求分析（S 级摘要）

## 任务信息

- Task ID: 202605250320-skills-namespace-disclaimer
- 日期: 2026-05-25
- 任务级别: S（纯文档微调，3 文件 29 行净增）

## 背景与目标

v1 阶段性结束后讨论 `skills/` 目录定位时，发现一个潜在风险：本项目自身就是
agent harness（产品内置 7 个 SKILL.md），而我们用 Claude Code / Codex 等
dev-time agent 推进本项目开发，命名空间相同（`SKILL.md` 标准格式）可能让人
误解"`skills/` 是给 dev agent 用的指令集"。

经过调研：

- Claude Code 实际只扫 `.claude/skills/`，不扫 repo 根 `skills/` → 机制上**目前不冲突**
- Codex 没有 SKILL.md 概念，读 `AGENTS.md` / `config.toml`
- OpenClaw（同领域 harness）用 precedence chain + `allowBundled` 隔离

**档 1 决策**（user 选择）：用纯文档明示这层语义边界，零代码改动。

## 输出

在 README.md / CLAUDE.md / AGENTS.md 各添加一段，明示：

- `skills/` 是本项目**产品内置 skill 注册表**，供最终用户使用
- **不是** dev-time agent 用的 skill
- dev-time agent skill 走各自工具的专用路径
- 两个命名空间互不污染

## 验收

- VC1: 3 个活文档（README / CLAUDE / AGENTS）都包含此说明
- VC2: 路由漂移脚本仍 0 mismatch
- VC3: 净增行数 < 30（保持微调级）
