# Kimi K3 task — T6-D `/tack/memory` 页面级精修

你是 Kimi Code K3，本轮由你主导 `/tack/memory` 页面级 UI/UX 精修。Codex 会在完成后做独立审计、验收、commit 与 push。你可以在本任务边界内自主决定局部实现方式，但不能扩大范围。

## 当前工作区与分支

- 仓库：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 当前分支必须是：`feat/202607192147-kimi-uiux-lane-c-t6d-tack-memory`
- 基线来自正式集成分支 `feat/202607192147-kimi-uiux-implementation` 的 `729e5f4`。

开始前先运行：

```bash
git status --short --branch
git log -1 --oneline --decorate
```

如果不在上述分支，或发现非本任务改动，立即停止并报告。

## 读取范围

只读取下列文件/目录；不要扫描仓库其它大范围路径：

- `src/app/(dashboard)/tack/memory/page.tsx`
- `src/__tests__/tack/memory-page.test.tsx`
- `src/components/hf/SearchInput.tsx`
- `src/__tests__/hf/search-input.test.tsx`
- `src/components/hf/ConfirmDialog.tsx`
- `src/components/tack/Pill.tsx`
- `src/components/hf/ErrorState.tsx`
- `src/components/hf/EmptyState.tsx`
- `src/components/hf/PageHeader.tsx`
- `src/lib/utils.ts`
- `src/lib/i18n.tsx`
- `src/lib/api/domains/agent.ts`
- `src/lib/api/types/agent.ts`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`
- 仅为找项目详情链接格式，可窄范围读取 `src/app/(dashboard)/codesets/page.tsx`、`src/app/(dashboard)/codesets/[id]/_components.tsx`、相关 Tack 测试模式；不要做全仓库扫描。

## 可写范围

只允许修改/新增：

- `src/app/(dashboard)/tack/memory/page.tsx`
- `src/__tests__/tack/memory-page.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6d-tack-memory-page.md`

不要修改 `commands.md`，不要修改 prompt 文件，Codex 会维护这些。

## 严禁事项

- 不要切分支、不要 merge、不要 rebase、不要 commit、不要 push。
- 不要启动/停止/重启任何服务，不要部署，不要触碰端口 `:3000`。
- 不要改后端、OpenAPI/generated types、依赖、lockfile、配置、Docker、CI 脚本。
- 不要做 T6-E/F/G/H 或其它页面。
- 不要使用 subagent。
- 不要用 `pkill -f` / `pgrep -f`。
- 不要写“后续可考虑”“按需”“A 或 B 均可”这类未决方案；本轮要给出可落地实现。

## 背景与已知源码事实

T6-D 来自实施计划：`/tack/memory` 对应 P31 #2—#7 + #9。

已知当前页面存在这些问题：

- `api.agent.listAllMemories({ limit: 300 })` 但页面没有提示“最多展示 300 条/结果上限”。
- 记忆行日期用 `(memory.created_at || '').slice(0, 10)`，应改为 `formatDate(value, locale)`。
- 长内容固定 `line-clamp-2`，没有可展开/收起 disclosure。
- `project_id` 只显示 `proj <前 8 位>`，没有条件链接。
- 删除确认是行内两个按钮，缺少统一确认体验和明确焦点回退。
- 搜索框是页面手写 input，应消费 `src/components/hf/SearchInput.tsx`。
- 筛选栏移动端目前不够横向滚动友好。
- 页面仍有大量 `zh ? ... : ...` 可见字符串，已有 `messages.*.json` 的 `tack.memory` key 但覆盖不足，需要补齐六语言同构 key。
- 现有测试 `src/__tests__/tack/memory-page.test.tsx` 只有错误态重试一条，覆盖不足。

API/类型事实：

- `AgentMemoryEntry` 字段包含：`id`, `scope?`, `project_id?`, `kind?`, `title`, `content`, `source?`, `created_at`, `updated_at?`, `last_used?`, `last_used_at?`, `use_count`。
- `listAllMemories` 返回 `{ memories: AgentMemoryEntry[] }`，没有已知 `total`/`next_cursor`。因此上限提示必须诚实表达“最多显示 300 条/当前请求上限 300”，不要断言后端一定截断或还有更多。
- `deleteAnyMemory(memoryId)` 删除任意记忆。
- `promoteMemory(memoryId)` 升格记忆。
- `formatDate(dateString, locale)` 在 `src/lib/utils.ts`。
- `ConfirmDialog` 在 `src/components/hf/ConfirmDialog.tsx`，基于 Radix，优先复用；如果要额外处理焦点回退，请用 trigger ref + `requestAnimationFrame`/effect 等局部方式，不要重写 Dialog。

## 目标：你主导完成 T6-D

请在可写范围内一次性完成以下页面升级：

1. 结果上限提示
   - 页面清楚展示当前请求最多 300 条。
   - 不要声称“被截断”除非有真实字段能证明；当前类型没有。
   - 文案要进入 `tack.memory.*` i18n。

2. 日期格式统一
   - 记忆行展示日期使用 `formatDate(created_at, locale)`。
   - 缺失/非法值时显示 i18n fallback（例如 `common.notAvailable` 或 `tack.memory.dateUnavailable`，由你基于现有 key 决定）。
   - 测试要用 mock/stub 钉住 `formatDate`，不要依赖机器 locale/时区。

3. 长内容展开/收起
   - 长内容默认折叠，提供“展开/收起”按钮。
   - 使用 `aria-expanded`、稳定 `aria-controls`；展开区域 id 必须全局唯一。
   - 短内容不要显示无意义按钮。
   - 保持列表密度，不破坏页面基础设计语言。

4. `project_id` 条件链接
   - 仅当 `memory.project_id` 存在时展示项目链接。
   - 先依据现有代码确认项目详情路由；如果是 `/codesets/[id]`，用 `/codesets/${project_id}`。
   - 文案/aria-label 进入 i18n。

5. 删除确认与焦点管理
   - 用共享 `ConfirmDialog` 取代行内确认。
   - 删除确认打开时说明将删除哪条记忆；标题优先用 title，空标题用 untitled fallback。
   - pending 期间确认按钮 loading/disabled。
   - 取消或删除成功关闭后，焦点应回到触发删除的按钮（若仍存在）。
   - 测试覆盖：不调用 `window.confirm`；打开 dialog；取消后焦点回退；确认后调用 `deleteAnyMemory`。

6. 搜索与筛选移动端体验
   - 用 `SearchInput` 替换手写 search input。
   - 清除按钮必须有本地化 `clearLabel`。
   - 筛选 facets 在移动端横向滚动，桌面仍可保持侧栏/分组。
   - Clear filters 文案进入 i18n，并包含活动筛选数量。

7. i18n 收编
   - 页面所有可见用户文案、toast、aria-label、empty/error/loading 辅助文案，尽量收进 `tack.memory`。
   - 六个 messages 文件的 `tack.memory` key set 必须完全一致、值非空。
   - 不要求专业翻译极致准确，但不得英文 key 遗漏导致页面露 key。

8. 测试
   - 扩展 `src/__tests__/tack/memory-page.test.tsx`。
   - 至少覆盖：
     - query error 仍显示 retryable ErrorState；
     - SearchInput searchbox/clear 行为；
     - filters 与 clear filters；
     - 300 条上限提示；
     - `formatDate(created_at, locale)`；
     - 长内容展开/收起 a11y；
     - `project_id` 条件链接；
     - 删除 ConfirmDialog、取消焦点回退、确认调用 API；
     - promote 成功/失败 toast 或 pending 行为中至少一个。

9. 报告
   - 新增 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6d-tack-memory-page.md`。
   - 报告必须用华文（新加坡中文），包含：
     - 分支、改动文件、未触碰范围；
     - 页面级 UI/UX 升级点；
     - 验收标准逐项对应；
     - 实际运行的命令和结果；
     - 已知风险/回滚方案；
     - 明确说明未部署、未触碰 `:3000`、未动 main。

## 自主权说明

本轮你可以自主做以下决策，不必等待 Codex：

- 是否在 `page.tsx` 内抽小组件/helper。
- 长内容阈值（建议按字符数和/或换行数判断，测试要覆盖）。
- `project_id` 链接展示格式。
- i18n key 命名。
- 测试组织方式和 mock 方式。

但每个决策必须能被源码证据支持，并在报告中简要说明。

## 必跑自检

完成后请运行并在最终输出和报告中记录：

```bash
git status --short
git diff --check
npm run test -- src/__tests__/tack/memory-page.test.tsx
npm run test -- src/__tests__/tack
npm run typecheck
npm run lint -- src/app/(dashboard)/tack/memory/page.tsx src/__tests__/tack/memory-page.test.tsx
```

同时运行一个六语言 key-set 检查脚本，确认 `messages/{en,zh,zh-TW,ja,ko,ru}.json` 的 `tack.memory` key 完全一致且无空值。

如果 `npm run lint -- <files>` 不是项目支持的形式，请改用项目现有可用 lint 命令，并说明。

## 最终输出

终端最终只需输出：

- `session_<id>`（如果 Kimi CLI 打印）
- 修改文件列表
- 自检命令结果摘要
- 是否有阻塞
- 不要 commit/push/deploy
