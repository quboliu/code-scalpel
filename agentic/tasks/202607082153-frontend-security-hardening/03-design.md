# 03 方案设计：前端安全 + 用户可感知止血（P0）

- Task ID: `202607082153-frontend-security-hardening`
- 分支/worktree: `fix/frontend-security-hardening`（基于 `main`）
- 级别: A/P（涉及鉴权入口 + XSS 安全面）
- 来源: `前后端工业级深度评审报告-20260709.md` G3 / G5 / N1 / N3

本设计由组长（Claude）给定，codex 按此实施；实施前按 AGENTS.md 补 `01-requirements.md` / `02-current-state.md`（可精简），实施后补 `04-verification.md` / `05-delivery.md` / `commands.md`。

## 总护栏（硬约束）

- **走根本解**，禁绕过/workaround/降级糊弄；渲染类组件 DOM id 必须全局唯一。
- **不碰后端**，不碰 docker live stack，**不 push**（组长统一 review）。
- 不改 BFF 会话核心逻辑（只给 `/api/draw/render` 加鉴权入口）。
- 工作区已有的 slate/yjs 依赖清理（package.json 删除项）**保留**，已确认无断链。
- 每项改动 `npm run typecheck` + `npm run test` + `npm run build` 必须通过。
- 前端用户路径改动需可被浏览器验证（组长会用 frontend-verify skill 做截图/DOM/console 门禁验收，实施时确保关键节点有稳定 DOM id/testid）。

## 子项 1：前端渲染错误兜底（G3）

**现状证据**：全仓 `error.tsx/global-error.tsx/not-found.tsx/loading.tsx` = 0，`ErrorBoundary` = 0（实测）。285 个 `'use client'` + 大量 dynamic-import 重型渲染引擎，任一渲染抛错→整页白屏。

**目标形态**：
1. 新建可复用局部错误边界 `src/components/common/ErrorBoundary.tsx`（class component，`componentDidCatch` 记录 + 品牌化降级 UI + 「重试」按钮 reset）。DOM id/testid 全局唯一（如 `data-testid="error-boundary-fallback"`）。
2. `src/app/(dashboard)/error.tsx`（路由段错误页，`'use client'`，含 reset）+ 根 `src/app/global-error.tsx`（含 `<html><body>` 兜底）+ `src/app/not-found.tsx` + 关键重页（codesets 详情/graph）`loading.tsx` 骨架屏。
3. 三大图视图（cards `CardsGraphView`、map `MapLibreView`、explorer `ExplorerView`）与绘图预览（graph-renderer/index、workbench-draw PreviewPanel）各包一层 `<ErrorBoundary>`，使**单视图崩溃不带垮整页**。
4. 错误 UI 风格对齐现有设计系统（shadcn token，亮模式基调），文案 i18n（en/zh 至少，其它语言可回退英文 key）。

**验收**：故意在某图视图 `throw new Error('boundary-test')`，**整页不白屏**、局部降级 UI 出现、其它区域仍可交互；构建/测试通过。

## 子项 2：SVG 消毒接线 + dompurify 显式依赖（G5 / N3）

**现状证据**：`dangerouslySetInnerHTML` 5 处 SVG 注入点裸注——`components/studio/editors/MermaidPreview.tsx:57`（且 `securityLevel:'loose'`）、`GraphvizPreview.tsx:43`、`ServerRenderPreview.tsx:57`、`components/graph-renderer/index.tsx:149`（被 10 组件复用）、`app/(dashboard)/workbench/draw/components/PreviewPanel.tsx:276`。现成消毒器 `src/lib/studio/sanitizeSvg.ts` 的 `sanitizeDrawioSvg`（DOMPurify + 外链剥离 + 单测）**生产调用点 0**。`dompurify` 是幽灵依赖（两处 import 但不在 package.json）。

**目标形态（根本解）**：
1. 评估 `sanitizeDrawioSvg` 是否适配所有 SVG 场景；若名称过窄，抽为通用 `sanitizeSvg(svg: string): string`（保留 drawio 专用逻辑作为可选参数或另一导出），放 `src/lib/studio/sanitizeSvg.ts` 或提到 `src/lib/security/sanitizeSvg.ts`。
2. **5 处注入点全部**在 `dangerouslySetInnerHTML` 前过消毒器。
3. mermaid 两处 `securityLevel:'loose'` 评估收紧为 `'strict'`；若某交互（click 事件/HTML label）确需 loose，则该处消毒器白名单放行必要标签，其余仍消毒——不要因个别交互放弃全部消毒。
4. `dompurify` + `@types/dompurify` 显式加入 `package.json` dependencies/devDependencies（消除幽灵依赖），`npm install` 更新 lock。

**验收**：构造含 `<script>alert(1)</script>` / `onload=` / 外链 `<image href="http://evil">` 的恶意 SVG 源，渲染后**脚本不执行、事件属性被剥离、外链被剥离**；正常 mermaid/graphviz/d2 图形渲染**不被误伤**（组长会真实验证）；`npm run build` 通过。

## 子项 3：`/api/draw/render` 补鉴权（N1，运行时坐实 200 未认证）

**现状证据**：`src/app/api/draw/render/route.ts` 的 `POST`（约 :68）无 `readSessionToken`/`validateCsrf`，边缘无凭证直打**运行时返回 200 + SVG**；对照 `/api/cs/render/*` 返回 401。

**目标形态（根本解，二选一，优先 A）**：
- **方案 A（优先，删重复入口）**：若前端所有 draw 渲染调用点可平滑改走 `/api/cs/render/{engine}`（已鉴权统一入口），则迁移调用点 + 删除 `/api/draw/render` 旁路。
- **方案 B（补鉴权）**：若 `/api/draw/render` 有不可迁移的独立职责，则在 POST 前置 `readSessionToken`（无会话 → 401 同形状信封）+ 非安全方法 `validateCsrf`，口径对齐 `/api/cs`。
- 实施前先 grep 出 `/api/draw/render` 的全部前端调用点，判定走 A 还是 B，在 01/02 文档说明决策依据。

**验收**：**无凭证 POST `/api/draw/render`（或其替代入口）返回 401**（当前 200）；登录态绘图工作台预览正常渲染不回归（组长真实浏览器验证）。

## 子项 4：Dockerfile 非 root + vitest setupFiles + 死代码清理

**现状证据**：`Dockerfile` runner 阶段无 `USER`（root 运行）；`vitest.config.ts` `setupFiles: []` 空（`@testing-library/jest-dom` 装了但 0 使用）；确认死代码 `components/decor/code-ticker-background.tsx`、`components/home/anatomy/AnatomyDiagram.tsx`（731 行）、`components/ui/language-toggle.tsx` 等 0 引用件。

**目标形态**：
1. `Dockerfile` runner 阶段加非 root 用户（Next standalone 产物目录属主/权限处理正确，确保 `docker-entrypoint.sh` 可执行、`public/__cs-config.js` 可写）。
2. `vitest.config.ts`：`@testing-library/jest-dom` **要么接入** `setupFiles`（若测试用到 DOM 断言），**要么删除**该 devDep（若无使用）——走根本解二选一，不要留死依赖。以「删除未使用 devDep」为默认，除非发现有测试依赖它。
3. 死代码清理：逐个 `grep` 复核 0 引用后删除（`code-ticker-background.tsx`、`AnatomyDiagram.tsx` 及同目录 `sketch.tsx`、`language-toggle.tsx`、`workbench/BucketExplorer.tsx`、`doc-collection/TagManagerDialog.tsx`、`studio/DocEditor.tsx` 等——**每个删前必须再 grep 确认 0 引用**，有引用的不删）。

**验收**：容器非 root 且页面正常（组长部署后核 uid）；`npm run test` + `npm run build` + `npm run typecheck` 通过。

## 回滚

- 各子项独立可回滚：错误边界/消毒/鉴权/死代码删除均为 additive 或纯删除，回滚即恢复。

## 交付要求

- 分子项 commit（`feat(ui): 渲染错误兜底` / `fix(security): SVG 消毒接线` / `fix(api): draw 渲染补鉴权` / `chore: 卫生清理`），正文华文，带 `task: 202607082153-frontend-security-hardening` footer。
- 补齐 04/05/commands。**不 push**，等组长 review + 浏览器验收。
