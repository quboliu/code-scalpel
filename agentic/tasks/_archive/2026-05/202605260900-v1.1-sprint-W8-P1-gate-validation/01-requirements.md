# 01-需求分析：W8 · P1 gate 验收准备 + 用户协作 checklist

> task-id：202605260900-v1.1-sprint-W8-P1-gate-validation
> 上游：kickoff §3 W8 P1 gate 验收 + W7 反直觉发现 (commit `2613978`)

---

## 1. 背景

v1.1 sprint W1-W7 代码侧 100% 完成（P0 MVP gate 4 主线 + P1 gate W5 MCP playbook + W6 synthesized edges + W7 nightly + per-request toggle + 真 A/B 量化）。

剩余 P1 gate 验收（按 kickoff §3）：
- MVP demo 5 分钟视频（用户录）
- Agent A/B 完整验收（用 W7 调整后的标准：accuracy / step 可控 不决 token）
- MCP 客户端真实采访（Claude Desktop / Cursor / Codex 接入 + 验 server-instructions playbook 返回）
- v1.1.0-mvp / v1.1.0-p1 tag

这些都需要用户协作。本 sub-task 准备协作脚本 + checklist 让用户顺手执行。

## 2. 目标

- 写 P1 gate 验收 checklist（user 一项项打勾的清单）
- 写 MVP demo 5 分钟视频脚本（场景顺序 + 关键 talk track）
- 写 MCP 客户端接入文档（Claude Desktop / Cursor 配置 + 验 playbook 真返回）
- 提供 v1.1.0-* tag 命令清单
- 整理 v1.1 sprint W1-W7 完整 commit history 给 release note 参考

## 3. 非目标

- 不真录 demo（用户做）
- 不真在 user 的 Claude/Cursor 接 MCP server（user 做）
- 不打 git tag（user 决策时机）
- 不重启 server / 部署改动

## 4. 输出

| 文档 | 用途 |
|---|---|
| `agentic/tasks/.../03-design.md` | 验收方案 + checklist |
| `docs/release/v1.1.0-p1-validation.md` | user-facing 验收 checklist |
| `docs/release/v1.1.0-demo-script.md` | MVP demo 5 分钟脚本 |
| `docs/release/v1.1.0-mcp-client-setup.md` | MCP 客户端接入 |
| `docs/release/v1.1.0-release-note.md`（draft）| commit history 整理 |

## 5. 约束

- 全部中文（按 CLAUDE.md 文档语言规则）
- 命令可复制即跑（不需 user 改 placeholder）
- 步骤数控制：每个 checklist 不超 15 项（避免 cognitive overload）

## 6. 验收

- ✅ 5 份 release 文档落盘
- ✅ checklist 含每步预期输出
- ✅ demo 脚本含每分钟关键点
- ✅ MCP 客户端接入有可运行 JSON config 模板
- ⏳ 用户协作真跑（不在本 task 范围）
