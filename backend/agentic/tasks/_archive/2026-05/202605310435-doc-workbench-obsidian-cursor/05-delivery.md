# 05 交付总结与闭环

## 文档信息

- Task ID: 202605310435-doc-workbench-obsidian-cursor
- 需求标题: `/workbench/doc` 重构为「Obsidian × Cursor」文档创作台
- 日期: 2026-05-31
- 状态: **代码侧已闭环（feature 分支）**；待用户浏览器验收 + 合并 main + 部署

## 1. 变更说明

把旧 3119 行单文件、3 栏 10 面板的 `/workbench/doc` 重构为「对 Obsidian 做 Cursor 式改造」的文档创作台。7 个垂直切片全部落地，每片真后端验证 + codex 独立复审硬化。

| 切片 | 内容 | commit |
| --- | --- | --- |
| S-1 | CM6 Live Preview（光标揭开语法 + Source/Reading 切换；自造 @codemirror/* 装饰层）| `1450164` |
| S-2 | IA-1 外壳（文档主区 + 单 AI 副栏 + 抽屉，无面板墙）| `bffc919` |
| S-3 | 对话流接入（createPlan→generate→proposal→采纳回写）| `3d05162` |
| S-4 | @ 上下文托盘（@项目/@模板 流入 createPlan）| `24b9484` |
| S-5 | Cursor 行内 diff 评审（@codemirror/merge 红绿 diff + 整体采纳）| `7830899` |
| S-6 | agent tool 内联活动（trace 时间线，DLP/搜索去面板化）| `7747dd6` |
| S-7c | 真集成（新 shell 替换旧 page.tsx，旧页存 page.legacy.tsx）| `ca194a1` |
| S-7b | C1 文档画布书感排版 | `829a50d` |
| S-7a | 全量 i18n（48 key × en/zh）| `5ae3b96` |

文档落盘：`CONTEXT.md`（领域词表）、`docs/adr/0008`（架构决策 + S-5 修订）、本任务 01-05 + commands。

## 2. 关键决策

- **编辑器**：自造 `@codemirror/*` 装饰层（研究 + codex 双轨确认；现成 live-preview 包均 alpha/停更，供应链风险）。
- **proposal 评审（S-5）**：经 codex 决策讨论选**方案 B**——行内 diff 可视化 + 整体采纳（保 agent_suggestion 溯源与状态机）；纯前端 per-hunk 否决。「逐块采纳」收窄为依赖后端 operation-level partial-apply 的 follow-up（ADR-0008 已修订）。
- **draw chat 复用**：有据偏离 ADR——doc 非流式更简单，自建自包含副栏，抽公共 chat 壳列后续重构。
- **tool 模型**：DLP/网页搜索/项目发现/trace = agent 内置 tool，对话内联露出、无面板。

## 3. 验证

全程真后端（localhost:8080，CORS *）+ puppeteer/chromium 症状级 e2e（非模拟）：S-1 光标揭开、S-3 采纳回写 137→674 字、S-4 列真实 7 项目、S-5 行内红绿 diff、S-6 41 步 trace 内联、S-7c 真页面过 auth 加载真 draft、S-7a 中英切换。每片 tsc exit 0 + codex 复审必修当场修复。详见 04-verification。

## 4. 未完成项 / Follow-up（明确登记）

- **发布对话框**：publishDraft 需选 project/space（旧页 PublishToSpacePanel），新 UI 暂隐藏发布按钮，待补对话框。
- **逐块/逐 operation 采纳**：依赖后端 operation-level partial-apply（P 级契约变更），独立立项。
- **@图集**：经 `plan_json.diagram_set_ids` 路由（主页面即如此），快速 follow-up。
- **生产硬化（各切片已记录）**：S-5 冻结 review 快照 + 后端显式 proposed 字段；S-3 长 generate 取消/进度、多轮 refinement session、apply 后全量 query invalidation；S-6 tool input/output 脱敏摘要 + 大 trace 虚拟列表。
- **协作者/评论/创作预设**：本次砍/推迟（单人写作为主），后续按需。
- **抽公共 GenericChatShell**：doc 与 draw 对话外壳统一。
- **测试数据清理**：验证期 e2e 在真 DB 造了约 15 个测试 draft（"S-3 验证文档"/"未命名文档"等），切换器可见。无 delete API，需手工归档。建议 SQL（**用户复核后执行**，is_archived 可逆）：
  ```sql
  -- 先看：SELECT id,title,created_at FROM documents WHERE title IN ('S-3 验证文档','S-3 冒烟测试文档') AND created_at::date='2026-05-31';
  -- 归档：UPDATE documents SET is_archived=true WHERE title IN ('S-3 验证文档','S-3 冒烟测试文档') AND created_at::date='2026-05-31';
  ```
  （"未命名文档"因可能与真实新建撞名，未纳入，请人工甄别。）

## 5. 闭环结论

- **代码侧 7 切片全部完成、真后端验证通过、经 codex 复审硬化**，已推送 `feat/doc-workbench-obsidian-cursor`。
- **待用户**：浏览器验收 → 合并 main → `ops/rebuild.sh frontend` 部署。合并前可删 `page.legacy.tsx`（git 历史亦可回滚）。
- 旧页保留为回滚兜底；新页未触 main / 未碰线上栈，合并前零影响。
