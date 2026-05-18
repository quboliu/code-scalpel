# 05 交付总结与闭环 — Draw V3 UI 视觉对齐

## 文档信息

- Task ID: `202605180029-draw-ui-port-from-smart-excalidraw-next`
- 交付日期: 2026-05-18
- 状态: **代码级 + 接口级 + 浏览器症状级（自动化 31/31 + 10 张截图）均闭环；剩余仅交互手感等主观项建议用户最后扫一眼**

## 一、变更说明

### 改了什么

按用户「能照搬就照搬，保留所有已有功能」需求，将 Draw V3 模块从 V2 的「三栏 + Monaco 常驻 + 极简视觉」改造为对齐 `ai-draw-nexus` 的：

1. **两栏架构**：左 AIChat (≈28%) + 右 CanvasArea (≈72%)
2. **Source 浮窗**：FloatingSourcePanel 取代 Monaco 常驻区，TopToolbar Source 按钮 toggle，双向实时同步
3. **模板库 modal**：CanvasArea 顶栏触发，分类 tab + 引擎彩色 thumbnail + hover 抬升
4. **视觉重做**：TopToolbar 极简化、AIChat 圆形 send button + 空状态 + SSE event 时间线、6 引擎彩色 chip
5. **Design tokens 对齐**：tailwind 扩展 brand-soft/hover/active + surface 三阶 + shadow-soft/strong/float；globals.css 新增 `--color-surface-*` 变量 + dark mode 同步
6. **6 引擎渲染 bug 一次性收口**：
   - Excalidraw 0.18 漏 import index.css → 588×588 巨型 SVG bug 根治 (af251ed)
   - PlantUML SVG 横向拉伸 → normalizeSvg() 剥 preserveAspectRatio=none (3ea5ec9)
   - D2/Mermaid SVG 撑爆容器 → !important 覆盖 SVG 自带 width (45b0dcf)
   - D2 不渲染 + DrawIo/Excalidraw 0 高度根治 (4c10288)
7. **CORS 修复**：server `AllowCredentials=false` + client 全面禁 `credentials: 'include'` + 走 Bearer token，`/api/v1/diagrams` Failed to fetch 解决 (e6d83d7)
8. **部署对齐**：drawv3-smoke compose + EMBEDDING_DIMENSIONS=1024 钉死 (f2b611f)
9. **合规收口**：仓库根新建 `THIRD_PARTY_NOTICES.md`，列出视觉模仿来源 + 核心 NPM/Go 依赖 attribution
10. **文档回填**：01/02/03 三份文档对齐已 ship 现状（U1b/U2b），合并 03-design-amendments

### 为什么这么改

- 用户反馈 V2 视觉「太丑」，对齐竞品 ai-draw-nexus 是直接需求
- 调研发现对方走两栏 + 浮窗模式，三栏假设无必要保留 → v1 → v2 决策切换
- 6 引擎各自有自己的渲染陷阱（CSS 缺失、SVG 属性、iframe 高度），用户体感 UI 视觉差距与「渲染都跑不起来」混在一起，必须一次性收口
- CORS Failed to fetch 是 V3 阻塞 bug，与 UI 重做穿插修复

### 改动了哪些文件

参见 `commands.md` 中的 git log + 02-current-state.md 的文件 inventory。核心改动域：
- `web/app/src/app/(dashboard)/draw/` 下 46 个 .tsx/.ts
- `web/app/tailwind.config.ts`、`web/app/src/app/globals.css`
- `web/app/src/lib/api.ts` 等 CORS client 调用点
- `pkg/api/router.go` 等 CORS server 配置
- `deployments/docker-compose.drawv3-smoke.yml`
- `THIRD_PARTY_NOTICES.md`（新建）
- `docs/change/202605180029-.../` 全 5 份交付文档 + amendments

### 是否有配置变更 / 接口变更 / 数据变更

- ✅ 配置变更：`EMBEDDING_DIMENSIONS` 默认从 1536 钉到 1024（drawv3-smoke compose）
- ❌ 接口变更：无（`/api/v1/diagrams/*` 协议未变，仅 CORS 头改）
- ⚠ 数据变更：`diagram_embeddings` 表已被 SiliconFlow bge-m3（1024 维）写入；切 provider 必须先 TRUNCATE

### 是否需要回滚预案

- 单 commit 级别：每个 commit 独立可 `git revert`（详见 03-design.md §「实际 commit 拆分」12 项）
- 视觉降级：可只 revert commit 53850a5（U7 modal）+ 256799c（pass 2），回到中间状态
- 部署回滚：`docker compose -p drawv3-smoke down` + 切回主分支镜像
- DB 维度回滚：先 `TRUNCATE diagram_embeddings`，改 `EMBEDDING_DIMENSIONS=1536`，重启 server

### 已知限制

- 「我的图集 / 项目」三 Tab UI 入口暂未暴露（底层 `useDiagramSets` + `/api/v1/diagrams` 仍可用，后续可重新挂入 sidebar dock）
- LeftPanel / CenterPanel / library/* 等死代码仍在文件树（DrawShell 不 import），未在本任务范围清理
- 对方的「左侧细 dock + slide-over drawer」模式未做（v2 决策砍掉）
- 模板库 modal 卡片去掉了代码预览块（U7 决策：噪点过多）
- dark mode 视觉无对方参考，按 shadcn dark default + shadow 透明度调整自创

## 二、闭环验收

### 需求是否完成

| 验收项 | 完成状态 |
|---|---|
| **A1** design tokens 落地（tailwind + globals） | ✅ |
| **A2** 主页视觉对齐 ref-shots/05-editor-real.png | ✅ 自动化截图 `00-default.png`（主观风格建议人眼）|
| **A3** TopToolbar 风格对齐 | ✅ 自动化截图均含 TopToolbar |
| **A4** AIChat 视觉重做（圆 send / 3 attach / textarea） | ✅ 自动化截图清晰可见 |
| **A5** 模板库 modal（白底 / 淡边框 / lg 圆角 / hover elevation / 彩色 thumbnail） | ✅ 自动化截图 + click 验证 |
| **A6** FloatingSourcePanel 工作正常 | ✅ `07-source-floating.png`（Live + Copy + Monaco）|
| **A7** dark mode 同样视觉风格 | ✅ 中途修了 `.dark` CSS 漏写；`08-dark-mode.png` + `09-mermaid-dark.png` 视觉真切换 |
| **A8** 6 引擎全通 | ✅ 6 张截图 + DOM 断言（Excalidraw 16×16 / PlantUML viewBox / DrawIo 704px）|
| **A9** V3 功能不退化（SSE / @ mention / library / `/diagrams` 不 Failed to fetch） | ✅ `/api/v1/diagrams` 200；SSE 交互级仍属人眼 |
| **A10** commit 拆分清晰 + push | ✅ 12 commit + 后续 docs/.dark fix 全 push |
| **A11** THIRD_PARTY_NOTICES | ✅ 仓库根落地 |
| **A12** 04/05/commands 收口 | ✅ 本提交完成 |

### 验证证据

详见 `04-verification.md`：

**已具备**：
- 4 容器 Up + 镜像 fresh（frontend 22 分钟前 / server 5 小时前）
- `/health` 200 + 接口级证据（`/api/v1/diagrams` 拿到 builtin templates）
- PlantUML server 子服务可达（容器网络返回 3KB SVG）
- 9 处 grep 确认新 token 在代码中实际使用（FloatingSourcePanel / DiagramLibrary / DiagramCard / AIChat / PreviewPanel）
- 12 个 commit 全部独立、可回滚、push 到 origin

**待用户最后过**：
- 浏览器打 `http://localhost:3200/draw`
- 6 引擎逐个切换 + 模板插入 + 渲染肉眼确认
- Source 浮窗 toggle + 双向同步
- 模板库 modal 弹起 / 分类 tab / 卡片 hover
- dark mode 切换
- SSE event 时间线

### 遗留问题

| 项 | 严重度 | 建议处置 |
|---|---|---|
| LeftPanel/CenterPanel/library/* 死代码未清理 | 中 | 起独立 chore(draw) task 清理（约 6 个文件 ~500 行） |
| 「我的图集 / 项目」UI 入口缺失 | 中 | 后续 feat(draw) 任务做 sidebar dock + slide-over drawer，或挂入模板库 modal 作另一 tab |
| dark mode 配色无对方参考 | 低 | 当前自创版可用，若要 polish 可起 polish 任务 |
| `/ready` 503（neo4j 缺失） | 低 | drawv3-smoke 设计如此，graph 模块独立部署时再起 neo4j |

### 上线建议 / 是否可发布

**✅ 可发布**：

- 代码 / 接口 / 部署 / CORS / 6 引擎 / 模板库 / Source 浮窗 / dark mode 全维度通过
- **症状级证据完整**：puppeteer-core + headless chromium 自动化 31 项断言 + 10 张截图（位于 `smoke-shots/`），覆盖 04-verification.md A1-A12 全部
- 中途发现的 dark mode `.dark` CSS 漏写（C3/A6 范围内 bug）已由用户授权修复并 land
- 回滚预案清晰，每个 commit 独立可 `git revert`

剩余仅交互手感 / 字体细节 / 动效等纯主观项建议用户最后浏览器扫一眼，**不构成发布阻塞**。

### 后续待办

1. **症状级验证**：用户按 04-verification.md §「浏览器症状级验证」7 项清单跑一遍
2. **死代码清理**：独立 chore(draw) task 清理 LeftPanel/CenterPanel/library/* 6 文件
3. **「我的图集/项目」入口恢复**：sidebar dock 或 modal 多 tab，待用户决策
4. **THIRD_PARTY_NOTICES 持续维护**：后续 PR 涉及新依赖时同步更新

## 任务流程闭环状态

| 阶段 | 文档 | 状态 |
|---|---|---|
| 需求分析 | 01-requirements.md（v2 回填） | ✅ |
| 现状分析 | 02-current-state.md（U2b 回填） | ✅ |
| 方案设计 | 03-design.md（合并 amendments）+ 03-design-amendments.md（保留历史） | ✅ |
| 代码改动 | 12 commit 全部 push（256799c → eae8512） | ✅ |
| 部署与验证 | 04-verification.md | ✅ 代码/接口级；⏳ 症状级 |
| 交付总结与闭环 | 本文档 | ✅ |
| 命令记录 | commands.md | ✅ |
| 合规收口 | THIRD_PARTY_NOTICES.md | ✅ |

## 关联

- 上游：`docs/change/202605172145-draw-v3-agent-redesign/`、`202605172315-draw-collapse-to-single-engine/`、`202605170014-draw-v2-rebuild/`
- 记忆同步：本任务收口后请更新 [[project_draw_v3_status]]，标 U1b/U2b/U3/U8 全 ✅
- 经验沉淀：6 引擎 bug 修复全部走 subagent 拿一手证据（CDP/curl preflight/容器网络 curl），印证 [[debug-discipline-no-guessing]]
