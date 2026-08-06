# 01 需求分析

task: 202606030216-composer-mention-slash
级别: A（多文件功能：前端共享组件 + 后端契约/resolver + 候选端点 + 切片落地）。涉及聊天请求契约的**加法式**扩展（向后兼容），按 A 处理并附简要回滚说明。

## 背景

受 SiYuan 笔记 `/` 面板启发，把「在对话框里用 `@` 引资源、用 `/` 调能力」统一成全站所有聊天 composer 的一等能力。设计经 /grill-with-docs 十一轮定案，落于 **ADR 0015**，词表见 CONTEXT.md「对话 Composer（@ 引用 / 命令）」一簇。本任务是该 ADR 的实施。

现状散落、互相漂移：`advisor/chat-input`（Cody，纯 textarea）、draw `MentionInput`（唯一有 `@`，裸文本 token）、`DocAiRail` + `DocContextTray`（doc 的结构化 Context attachment）、code-agent composer 几未建。`@` 是半成品待统一，`/` 全新。

## 目标

1. 抽出**单一共享 `Composer` 组件** + 注入式能力注册表，覆盖所有聊天 composer。
2. `@` = 引用资源（名词），负载走**结构化附件**（与人读文本解耦），后端**按 kind 分类水合**。
3. `/` = 调用能力（动词），来源 = **Skill 系统**（写 skill 即上 `/`）+ 少量内置转控命令；执行 = **arm-the-turn**（模式 chip + 正文 + `@` 槽，Enter 发普通 agent 轮）。
4. 切片 **draw → doc → Cody → code-agent**，每片整条纵切跑通再下一片。本任务先交付**切片 1（draw）**为参考实现，并铺好契约供后续切片复用。

## 非目标

- 不做 `/workbench/doc` 的 Plate 文档编辑器区块面板（另一项工程）。
- 不做内联 contenteditable chip（CJK IME 坑，托盘模式替代）。
- 不做 launch 式整流程 skill run（走 `execution_mode`/`steps`），v1 只 arm-the-turn。
- 不做 `@` 别人 public 资产的借指针引用——**Fork-first 原则**：必先 Fork 成自己的才能 `@`，候选恒 owner-scoped。
- v1 `@` 不含 codeset 内 `符号`/`文件`（依赖 codeset 分析结果，后补）。

## 用户故事

- 作为 draw 用户，我在画图对话框打 `@` → 浮层按 kind（codeset/图集/图范式）分组列出**我自己的**资源，选中落成可删 chip 托盘；发消息时 agent 收到结构化引用并据此取证/参考。
- 作为 draw 用户，我打 `/` → 浮层列出当前引擎可用的 skill 命令 + 内置命令；选 `/某skill` 落「模式 chip」，我补正文按 Enter，该 skill 的方法论拌进这一轮。
- 作为想引用社区资源的用户，我在「浏览全部…」里 Fork 别人的 public 资源到自己名下，之后它才出现在 `@` 候选里。

## 输入输出

- 输入：用户在 composer 的击键（`@`/`/` 触发）、选中的资源/命令、正文。
- 输出：一条携带 `{message, references[], command?}` 结构化负载的聊天请求；后端按 kind 水合后喂 agent；agent 回复。

## 影响范围

- 前端：新增共享 `Composer`；改 draw `AIChat`/`MentionInput` 接入；`SubmitPayload`/draw 请求加结构化字段。
- 后端：`drawchat.Request` 加 `references[]` + `command`；新增 per-kind resolver；`/projects`、`/doc-creation/templates` 候选端点补 `q` 搜索；`/agent/skills` 补上下文过滤。

## 约束

- 遵循 CLAUDE.md 全流程；commit 正文中文；技术标识符保英文。
- **subagent 在 worktree 内只跑 type-check / go build / go test，绝不 `docker compose up/build/recreate`**（固定 container_name + 相对 bind mount 会把主 DB 卷重指到 worktree 空目录而 wipe 数据）。docker 构建与 live 验证由主控（我）在主仓库目录执行。
- 验证打**真实 live** 前端（用 `frontend-verify` skill），不模拟。
- 不碰用户分支 `feat/complete-test-system`、`feat/ui-premium`。

## 风险

- **契约漂移**：前后端并行，靠 03 冻结的契约（kind 枚举 + Reference 结构 + 端点形状）对齐；主控负责集成 review。
- **draw 回归**：从裸 token 迁到结构化引用，需保证现有画图链路不退化——切片 1 验证以真实画图对话为准。
- **codeset inline 爆 context**：codeset 必走检索句柄/工具，绝不整库 inline。

## 验收

- 共享 `Composer` 落地，draw 接入；`@`（codeset/图集/图范式）+ `/`（draw skills + 内置）在 live 上跑通（frontend-verify：截图 + 量 DOM + console error 0）。
- draw 由裸 token 迁到结构化 `references[]`，画图对话不退化。
- 后端 per-kind resolver + 候选端点 `q` + skill 过滤就位，`go build`/`go test` 通过。
- 契约文档（03）可被切片 2-4 直接复用。
