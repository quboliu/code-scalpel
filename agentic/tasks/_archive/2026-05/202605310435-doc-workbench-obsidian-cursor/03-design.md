# 03 方案设计

## 文档信息

- Task ID: 202605310435-doc-workbench-obsidian-cursor
- 需求标题: `/workbench/doc` 重构为「Obsidian × Cursor」文档创作台
- 日期: 2026-05-31
- 负责人: Claude Code

> 设计原则（借鉴 Matt Pocock `to-prd`）：本文档**只记决策**——接口/交互/契约级的决定，
> **不钉死具体文件路径与代码片段**（它们随实现漂移、最先过期；真实路径落在实施 commit 与 04 验证）。
> 架构级决策另见 `docs/adr/0008-doc-workbench-obsidian-cursor.md`（status: accepted）。

## 1. 设计目标

以「对 Obsidian 做一次 Cursor 式改造」的统一心智，一并根治 A（IA 过载）/B（主闭环被埋）/C（视觉粗糙）/D（编辑体验），且 **markdown 保持唯一真源、不动后端**。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 启用 Plate 做 Notion 式块状 WYSIWYG | 手感最好 | 破坏 markdown agent 链路、需双向序列化、行内 diff 难 | 否 |
| B | 仅把 Monaco 换更柔的 markdown 编辑器 | 改动小 | 治标不治本，仍是源码写作手感 | 否 |
| C | **CM6 + Obsidian Live Preview + Cursor 行内 diff + IA-1** | 根治四痛点、markdown 链路零改 | CM6 live-preview 与行内 diff 有实现不确定性 | **是** |

## 3. 最终方案

### 3.1 方案说明（详见 ADR-0008）

- **编辑器**：CodeMirror 6，四档视图 **Live Preview / Source / Reading / Diff 评审**；markdown 真源；Plate 弃用。
- **IA-1**：文档主区（主角）+ 单条 AI 对话副栏 + 按需抽屉；单文档聚焦。
- **交互**：对话流副栏；Proposal = 文档内行内 diff，逐块 Accept/Reject → 新 Revision；在途自动进 Diff 评审视图。
- **@ 上下文**：一个 @ 入口收纳 `@项目`/`@图集`（取证）、`@模板`（定结构），替代三个散落选择器。
- **Tool vs UI**：DLP/网页搜索/项目发现/trace/意图推断 = agent 内置 tool，无面板，仅对话内联露出（Claude Code 式）；只有需人操作者给 UI。
- **保留 UI**：文档画布、对话 composer、行内 diff 评审、顶栏（切换/保存/Publish）、Revisions 抽屉；协作者=分享弹层（二级）；评论/预设 = 砍/推迟。
- **视觉 C1**：外壳继承新首页 token；文档画布单独一套书感正文排版（字体/行高/行宽~70 字符/标题层级）。
- **i18n**：全量 `workbench.doc.*`（en/zh）；输出语言与 UI locale 解耦。

### 3.2 选择理由

markdown 真源 → agent proposal 链路零改；Live Preview 根治"代码编辑器感"又不付块模型代价；"文档主角 + 单 AI 副栏 + 渐进式"一次解决 A+B（同一病根：无主次）。

## 4. 实施切片（Vertical Slices）

> tracer bullet：每片端到端、独立可演示。第一片先打掉最大风险。

| 编号 | 切片标题 | 类型 | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 〔spike〕CM6 Live Preview：换掉 Monaco，Source⇄Live Preview 切换 + markdown 往返 + 语法随光标揭开 | HITL（决定全案可行性） | — | US-1,US-2 | 打开文档、切视图、编辑往返无损 |
| S-2 | IA-1 外壳坍缩：3 栏 → 主区 + 单 AI 副栏 + 抽屉骨架 | AFK | S-1 | US-7 | 布局渲染、无面板墙（截图）|
| S-3 | 对话流副栏：复用/抽取 draw chat 外壳，goal→proposal 走对话 | AFK | S-2 | US-3 | 发消息得 proposal |
| S-4 | @ 上下文托盘：统一 @ 入口替代三选择器 | AFK | S-3 | US-5 | @ 一个项目/模板成功挂载 |
| S-5 | Cursor 行内 diff 评审：proposal→文档内 diff，逐块裁决→Revision | HITL（patch→hunk 映射）| S-1,S-3 | US-4,US-7 | 生成 proposal、接受某 hunk、落 Revision |
| S-6 | agent tool 内联：DLP/web/discovery/trace 去面板化，对话内联活动 | AFK | S-3 | US-6 | 触发 tool 见内联活动、无面板 |
| S-7 | C1 正文 token + i18n 全量补齐 + Reading 视图 + Publish/分享 | AFK | S-2 | US-8,US-9,US-1 | 视觉走查 + locale 切换 |

## 5. 变更点清单（决策级）

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块级） | doc workbench 整页重写 | 拆 2800 行单文件；编辑器换 CM6 |
| 代码 | PlateEditor / `@udecode/plate*` | 弃用（本任务不删，标记死代码）|
| 接口 | doc-creation API | **不改**，仅前端消费方式变 |
| 配置 | 新增 CodeMirror 6 依赖 | — |
| 文档 | CONTEXT.md / ADR-0008 | 已落盘 |

## 6. 接口 / 数据结构 / 配置变更

- 接口: 无后端变更。
- 数据: `documents.content`（JSONB）继续不写入；markdown 仍为真源。
- 配置: 前端加 CM6 相关包。

## 7. 兼容性影响

- 后端兼容: 完全兼容（不改 API/表）。
- 数据兼容: 与 `/doc-collections` 共用 `documents` 表，读写格式不变。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| CM6 Live Preview 实现难 | 拖累全案 | S-1 先 spike | spike 结论 |
| patch→源码 hunk 映射 | 行内逐块评审做不出 | S-5 前验证 | proposal patch 结构 |
| draw chat 复用受阻 | 对话流另造 | S-3 评估、必要时抽公共壳 | 复用评估结论 |

## 9. 回滚方案

- 前端整页重写，灰度可按路由切换；保留旧 `page.tsx` 一个 release 周期，出问题切回。
- 不涉及后端/数据迁移，回滚无数据风险。

## 10. 验证方案

- 构建: 前端 `npx tsc --noEmit` + `next build`。
- 部署: `ops/rebuild.sh frontend`（不碰 DB）。
- 冒烟（症状级、真实 deployed endpoint）: 打开 `/workbench/doc`，逐切片按 AC-1..AC-9 用 headless 截图 + 真实操作验证。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 `/workbench/doc` 前端；不动后端、不删 Plate、不做协同/移动端。
- 需补充事项: S-1 spike 结论将回写本文档与 ADR-0008 consequences。
- **实施待用户单独开工指令**，本任务当前仅完成分析与设计。
