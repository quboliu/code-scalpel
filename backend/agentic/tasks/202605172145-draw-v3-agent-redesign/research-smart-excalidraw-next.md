# 调研专题 —— 参考开源仓库 smart-excalidraw-next

## 文档信息

- Task ID: 202605172145-draw-v3-agent-redesign
- 日期: 2026-05-17
- 调研对象:
  - GitHub 仓库: https://github.com/liujuntao123/smart-excalidraw-next
  - 在线演示站: https://ai-draw-nexus.aizhi.site/
- 本地 clone 路径: `/tmp/smart-excalidraw-next`（`git clone --depth 1`）

## 1. 重要前置判定：两份源不同源

**GitHub 仓库与在线演示站并非同一份代码。**

- 在线演示站（AI-Draw-Nexus）是作者新建的下一代 Vite SPA，目前未开源；
- GitHub 仓库是上一代 Next.js 版本，作者 README 中已表明「全面升级、迁移到新版」。

→ 含义：本任务原文中「完全参考甚至照搬」的指令必须**降级**为「参考 GitHub 仓库的设计与代码 + 参考演示站的视觉感受（但无源可拿）」。前者的功能粒度可逐行借鉴，后者只能从最终渲染推断（且 fetch 仅得到 SPA 空壳 HTML，本调研未能取得视觉证据）。

## 2. 仓库基本情况

| 项 | 值 |
| --- | --- |
| 框架 | Next.js 16 (App Router) + React 19 |
| 语言 | JavaScript（无 TypeScript） |
| 画布 | `@excalidraw/excalidraw` 0.18.0（唯一引擎） |
| 编辑器 | `@monaco-editor/react` 4.7.0 |
| 样式 | Tailwind CSS v4（`@theme inline`） |
| UI 组件 | **全部手写**，无 shadcn / Radix / AntD |
| AI SDK | **无**，直接 `fetch` OpenAI / Anthropic |
| 状态管理 | `useState` 提到根组件，无 Zustand / Redux |
| 测试 | 无 |
| 许可证 | README 中声明 MIT，**仓库根目录无 LICENSE 文件**（不规范） |

## 3. 形态本质

是一个**单页面、单文档、纯生成式**工具：

- 一次对话 = 一次 HTTP 请求 = 一次 LLM completion
- 无对话历史 / 无 agent 循环 / 无工具调用 / 无项目引用 / 无模板库
- 只针对 Excalidraw 一种引擎（产物是 `ExcalidrawElementSkeleton` JSON）

## 4. UI 形态摘要

经典两栏布局：

```
顶部 Header (品牌 / 历史 / 配置)
┌────────────────────┬──────────────────────────┐
│  Chat 输入 (上 50%) │                          │
│  ──────────────────│                          │
│  Monaco 编辑器(下半)│   Excalidraw 画布        │
│                    │   (含原生工具栏)         │
└────────────────────┴──────────────────────────┘
底部 Footer
   ↑ 中间分隔条可横向拖（百分比宽度）
   ↑ 左半内部上下五五分（固定，不可拖）
```

视觉特征：

- 极简灰白、几乎不用阴影、无暗色模式
- 字体 Geist Sans / Geist Mono
- 按钮 `rounded` (4px) / `rounded-lg` (8px) 统一
- 仅个别按钮使用紫粉渐变

交互特征：Chat 三 Tab（文本 / 文件 / 图片）共享一个图表类型下拉（22 种），回车发送，Shift+Enter 换行。

## 5. AI 设计要点（最值钱的资产）

参考 `lib/prompts.js`（约 220 行），其核心结构：

1. **任务声明**：以 ExcalidrawElementSkeleton API 为输出协议，结合 Binding / Containment / Grouping / Framing 几个机制做布局。
2. **输出约束**：只输出 JSON，无其它文字。
3. **22 种图表类型的视觉规范**（每种 4-8 行）：定义形状选择、连接方式、布局原则、配色建议。
4. **ExcalidrawElementSkeleton API 教学**：rectangle / ellipse / diamond / text / line / arrow / freedraw / image / frame 八类元素的属性与示例。
5. **9 个完整 JSON 示例**作为 in-context demonstrations。

**用户消息模板**（`USER_PROMPT_TEMPLATE`）会按用户当前选中的图表类型，动态注入对应的视觉规范字符串；若用户选 `auto`，则注入全部 22 种类型的摘要 + 选择指南。

→ 这个分层（任务 / 输出协议 / 视觉规范 / API 教学 / 示例）是参考仓库可直接结构性迁移到 code-scalpel 的**最重要资产**：**不能字面复制（与多引擎场景不匹配），但分层骨架可借鉴**。每个引擎写一份自己的对应文档（Mermaid 语法手册 / PlantUML 语法手册 / 等）。

## 6. 服务端与流式协议

- `app/api/generate/route.js` —— 自己实现 SSE，chunk 包 `data: {"content":"..."}\n\n`
- `lib/llm-client.js` —— 同时实现 OpenAI 与 Anthropic 两种协议（双解析器），支持图片 base64 多模态
- `app/api/models/route.js` —— 动态拉取 OpenAI / Anthropic `/models` 列表给前端
- 多 provider 配置：`lib/config-manager.js` 在 localStorage 维护多份配置（克隆 / 激活 / 切换），并支持服务端密码兜底（用户输 `ACCESS_PASSWORD` 走服务端配置）

## 7. 流式 + 边收边修补 + 边渲染

`app/page.js` 主循环（约 241-313 行）：

- `reader.read()` 流式拉取
- 按 `\n` 切行 → 解析 `data: ` JSON
- 累积字符串 → 调 `repairJsonClosure` + `fixUnescapedQuotes`（`lib/json-repair.js`，约 207 行）
- 解析成功 → `convertToExcalidrawElements` → 喂给画布
- 并对每个箭头跑 `optimizeArrows`（`lib/optimizeArrows.js`，约 206 行纯几何）拉直到元素边中点

→ 「JSON 边流边修复」对 Excalidraw 是必要的，对 Mermaid / PlantUML / Graphviz / D2 等行式 DSL **不适用**（行式 DSL 需要「按行 try-render」策略）；「箭头几何优化」对 Excalidraw / Draw.io 这类显式坐标引擎适用，对自带布局的引擎不适用。

## 8. 可借鉴清单（按优先级）

### 8.1 强烈建议结构化迁移（重写）

| 优先级 | 内容 | 参考路径 |
| --- | --- | --- |
| ★★★★★ | System Prompt 分层骨架 + 图表类型分类法 | `lib/prompts.js` |
| ★★★★★ | 流式 + 修补 + 渐进解析的客户端模式（适配各引擎不同策略） | `app/page.js:241-313` + `lib/json-repair.js` |
| ★★★★ | 多 LLM 配置管理 UI（多份 + 激活 + 模型动态拉取 + 服务端密码兜底） | `lib/config-manager.js` + `lib/llm-client.js` + `app/api/models/route.js` |
| ★★★★ | 图表类型选择器 + 视觉规范注入 prompt 的双下拉模式 | `lib/prompts.js` 的 `USER_PROMPT_TEMPLATE` |
| ★★★ | 三 Tab 输入区（文本 / 文件 / 图片）+ 多模态上送 | `components/Chat.jsx` + `lib/image-utils.js` |
| ★★★ | 左右可拖拽分隔骨架（升级为三向 + 折叠） | `app/page.js:404-538` |
| ★★ | 历史记录抽屉（localStorage + 回放） | `lib/history-manager.js` |

### 8.2 可字面复用（MIT，但需署名 + 验证）

仅以下三个工具类**逻辑独立、领域通用**，可在 code-scalpel 中带原文件头注释复用：

- `lib/json-repair.js`（207 行）
- `lib/optimizeArrows.js`（206 行，纯几何）
- `lib/image-utils.js`（227 行）

字面复用须满足：

1. 文件头加注 `// Adapted from smart-excalidraw-next (MIT) — https://github.com/liujuntao123/smart-excalidraw-next`。
2. 在 code-scalpel 根目录新增（若不存在）`THIRD_PARTY_NOTICES.md`，追加完整 MIT License 文本 + 原作者署名。
3. 落地后补充自有单测用例（参考仓库无任何测试）。

### 8.3 不建议迁移

- 整体 `app/page.js`（640 行单文件） —— 状态全在顶层，与 code-scalpel 的 Zustand 风格冲突
- `ConfigManager.jsx`（644 行）—— UI 与业务耦合，只参考状态机
- 视觉极简灰白 + 无暗色模式 —— 与 code-scalpel 暗色 + VSCode 风冲突
- Tailwind v4 / Next 16 / React 19 升级 —— 不在本任务范围
- Vercel Analytics 等基础设施

## 9. 风险与边界

- **R-LIC**：仓库 README 写 MIT 但仓库无 LICENSE 文件。安全做法：纯字面复用前先给原仓库提 PR 补 LICENSE 文件，等合并后再字面复用；做「参考性重写」则完全无障碍。本任务默认采取「参考重写」策略。
- **R-SCOPE**：参考仓库**仅 Excalidraw 单引擎、单轮 completion、无 agent**。code-scalpel 的诉求是 6 引擎 + 多轮 agent + 项目集成，**架构上无法照搬**，只能借 UI + Prompt 工程精华。
- **R-MAINT**：参考仓库未来很可能不再维护（作者已迁至闭源新版）。借鉴需要做「一次性吸收」，不期待持续追新。
- **R-VISUAL**：在线演示站作为视觉灵感来源，但无源可拿、且不开源。本任务 UI 设计以 code-scalpel 主题为底，借鉴参考仓库的「功能性布局」，不模仿演示站具体视觉细节。

## 10. 关键文件速查表（路径供后续设计文档引用）

| 角色 | 路径（参考仓库内） |
| --- | --- |
| 主入口 | `app/page.js` |
| System Prompt + 视觉规范 | `lib/prompts.js` |
| LLM 客户端（双协议 + SSE） | `lib/llm-client.js` |
| 流式生成 API | `app/api/generate/route.js` |
| 箭头几何优化 | `lib/optimizeArrows.js` |
| JSON 流式修复 | `lib/json-repair.js` |
| 多配置管理器 | `lib/config-manager.js` |
| Excalidraw 画布封装 | `components/ExcalidrawCanvas.jsx` |
| Chat 三 Tab 输入 | `components/Chat.jsx` |
| Monaco 编辑器壳 | `components/CodeEditor.jsx` |
| 历史记录 | `lib/history-manager.js` + `components/HistoryModal.jsx` |
| 设计 token | `lib/design-system.js` |
| 图表类型常量 | `lib/constants.js` |
