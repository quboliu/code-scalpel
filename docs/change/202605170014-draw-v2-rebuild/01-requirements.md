# 01 需求分析 —— Draw 模块 V2 重构（6 引擎统一）

## 文档信息

- Task ID: 202605170014-draw-v2-rebuild
- 任务等级: A 级（大改造，多文件，跨多 Phase）
- 日期: 2026-05-17
- 分支 / Worktree: `feat/draw-rebuild` @ `/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/feat/draw-rebuild`

## 需求背景

用户调研了 [ai-draw-nexus.aizhi.site](https://ai-draw-nexus.aizhi.site)（实际是开源项目 [liujuntao123/smart-draw](https://github.com/liujuntao123/smart-draw) 的部署品牌名，license: PolyForm Noncommercial 1.0.0，2026-05-14 仍活跃维护）。该产品提供"自然语言 → 专业图表"的双引擎（Excalidraw + Draw.io）+ 20+ 图表类型 prompt 体系。

我们当前的 `/draw` 模块只有单引擎 Excalidraw + 通用 AI Chat，相比 smart-draw 功能差距明显，需要重构。

## 目标

1. **支持 6 种绘图引擎**（明确要求）：
   - Mermaid
   - Excalidraw（已有，要重组进新架构）
   - Draw.io
   - PlantUML
   - Graphviz
   - D2lang

2. **对标 smart-draw 全部已知功能**：
   - 20+ 图表类型模板库（流程图 / ER / UML / 甘特 / 思维导图 / 网络拓扑 / SWOT / 鱼骨 / 泳道 / 状态机 / 等）
   - AI 自动选择最合适的图表类型
   - 浏览器本地存配置 + 用户自带 API key 模式
   - 服务端托管 LLM + Access Password 模式
   - SSE 流式输出
   - IndexedDB 项目 / 历史持久化
   - 国际化（en/zh）
   - JSON 修复 / 箭头优化等后处理算法

3. **保留并增强我们的差异化资产**：
   - `/api/draw/mcp` 端点（smart-draw 没有）—— 扩展到全部 6 引擎
   - `ai-sdk` 抽象（换模型 / tool calling 容易）
   - 复用现有认证 / 路由 / 国际化 / theme 体系

4. **代码复用策略**：
   - 用户明确表态：不弃用 ai-draw-nexus 的代码，"能用就复用，没有的我们再改再新增"
   - 因为本项目非商用，PolyForm Noncommercial license 不阻挡复用
   - 但要在交付文档中标注 license 来源 + 风险（未来若商用要重新评估）

## 非目标

- 不动 `_legacy/` 现有 Draw 代码（物理隔离硬约束）
- 不实现实时多人协作（smart-draw 也没有，且工程复杂度高）
- 不做付费墙 / 团队空间 / 权限管理
- 不实现"图片 OCR 反推图表代码"等高级多模态输入（可作 P2 待办）

## 输入输出

- 输入：
  - 现有 `/draw` 代码（含 Excalidraw、AI Chat、MCP 端点）
  - smart-draw 公开仓库（按需 fork / clone / 提取代码片段）
  - Kroki Docker 镜像（PlantUML 必需的服务端渲染服务）
  - 现有 `ai-sdk` + `OpenAI compatible` 配置体系

- 输出：
  - 全新的 `_v2/` 多引擎绘图模块
  - 6 种 engine adapter 各一份实现
  - 多引擎统一的 AI Chat / 模板库 / 项目管理 / 导出
  - `/api/draw/mcp` 扩展到 6 引擎
  - `docs/draw-user-guide.md` 用户文档
  - 完整 5 文档交付（01/02/03/04/05）

## 影响范围

- 新增：`web/app/src/app/(dashboard)/draw/_v2/`（全部新代码）
- 改造：`web/app/src/app/(dashboard)/draw/page.tsx`（变成 dispatcher）
- 移动：现有 `web/app/src/components/drawing-agent/*` 及相关 `/api/draw/chat/route.ts`、`/api/draw/mcp/route.ts` → `_legacy/`
- 新增 API：`/api/draw/render`（Kroki proxy）
- 新增 Docker 服务：`kroki/kroki` + 可选 `kroki/mermaid` 等 companion（PlantUML 必需）
- 新增 npm 依赖：`mermaid`、`@hpcc-js/wasm-graphviz`、`@terrastruct/d2`（或社区 WASM 替代）、Monaco editor、jsPDF 等

## 约束条件

- **物理隔离**：`_v2/` 与 `_legacy/` 完全独立，沿用 V2 graph 重构验证过的范式
- **smart-draw 代码复用**：标注每段复用的 license / 来源；按非商用 license 使用，不打算与原作者发起 PR 回流
- **不动现有 Graph 模块**：本任务完全聚焦 Draw 模块
- **不破坏现有认证 / 路由 / 国际化**
- **Kroki 服务必须用 Docker 编排起来**（不能假设用户手动起）

## 风险点

| 风险 | 影响 | 缓解 |
| --- | --- | --- |
| Kroki 容器吃资源（500MB-1GB） | 用户机器变慢 | docker-compose profile 控制；默认起；提供 `KROKI_BASE_URL` 指向 https://kroki.io 公共服务的 fallback |
| Draw.io iframe 跨域通信 | 通信失败 / 安全 | 严格验证 PostMessage origin + 用官方 embed.diagrams.net |
| WASM 体积（Graphviz/D2 各 ~5MB） | 首屏慢 | 动态 import / lazy load，只在用户切到该 engine 时加载 |
| smart-draw prompt 资产质量未知 | AI 生成质量 | 先按它的 prompt 上线，对比效果后再决定改或不改 |
| smart-draw license 风险（未来商用） | 法务问题 | 文档明确标注；商用前法务复审；现在不是商用所以不阻塞 |
| 6 引擎 + AI + 模板 + 项目管理 → 工程量大 | 工期失控 | 分 5 Phase 上线，Phase 1 优先打通骨架 + 1 个 engine |

## 验收标准

### 功能验收（必须）

- 6 种引擎都能在浏览器里完整跑（输入代码 → 看到正确渲染的图）
- AI Chat 能基于自然语言生成各种 engine 的图，且能在画布内继续编辑
- 模板库覆盖 smart-draw 列出的 20+ 图表类型
- 导出 SVG / PNG / PDF 三格式都可用
- IndexedDB 项目能保存、列表、加载
- MCP 端点 `/api/draw/mcp` 暴露全部 6 个 engine 的 tool
- `?engine=legacy` 仍能进入旧 Draw（物理隔离验证）

### 工程验收

- `next build` 通过
- chromium 症状级验证每 Phase 至少一次截图
- 完整 5 文档交付 + commands.md
- 用户文档 `docs/draw-user-guide.md` 落盘

### 性能验收

- 首屏 < 3s
- 切换 engine < 1s（含 WASM 懒加载）
- AI 生成 → 渲染 < 5s（不含 LLM 推理时间）
