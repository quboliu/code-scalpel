# T6-D `/tack/memory` 页面级精修报告（Lane C）

- 批次：T6-D（P31 #2—#7 + #9）
- 分支：`feat/202607192147-kimi-uiux-lane-c-t6d-tack-memory`（基线 `729e5f4`，来自 `feat/202607192147-kimi-uiux-implementation`）
- 执行者：Kimi Code K3；审计/验收/commit/push 由 Codex 负责
- 修订记录：v1 初版完成后，Codex 审计发现 3 处缺陷（英文单数计数、项目短链接可见前缀未 i18n、promote pending 硬编码 `...`），K3 已在本报告 v2 中全部修正，详见文末「Codex 审计缺陷修正」一节。

## 改动文件

- `src/app/(dashboard)/tack/memory/page.tsx`（重写页面逻辑与行组件）
- `src/__tests__/tack/memory-page.test.tsx`（由 1 条扩展至 11 条）
- `messages/en.json`、`messages/zh.json`、`messages/zh-TW.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`（仅 `tack.memory` 块重构，44 个 key 六语言同构）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6d-tack-memory-page.md`（本报告）

## 未触碰范围

- 未改 `commands.md`、prompts 文件（工作区中该两处改动为 Codex 既有任务管理文件，本批未写入）。
- 未改后端、OpenAPI/generated types、依赖、lockfile、配置、Docker、CI 脚本。
- 未做 T6-E/F/G/H 或其它页面；未改共享件（`SearchInput`、`ConfirmDialog`、`Pill` 等仅消费）。
- 未 commit、未 push、未 merge、未 rebase、未切分支。
- 未部署、未启动/停止任何服务、未触碰端口 `:3000`、未动 main。

## 页面级 UI/UX 升级点

1. **结果上限提示（P31 #2 / B5）**：页首固定展示 `tack.memory.limitNotice`（“Showing up to 300 memories per request.”）。因 `listAllMemories` 返回类型只有 `{ memories }`、无 `total`/`next_cursor`，文案只陈述“单次请求读取上限 300”，不断言截断或是否还有更多。
2. **日期格式统一（P31 #3）**：记忆行日期改用 `formatDate(created_at, locale)`；`created_at` 缺失或非法时回退 `common.notAvailable`。测试用 `vi.mock('@/lib/utils')` 部分 mock 钉住 `formatDate`，断言以 `('2026-07-01T10:00:00Z', 'en')` 调用，且不依赖机器 locale/时区。
3. **长内容展开/收起（P31 #4）**：阈值 = 内容超过 160 字符或含换行（自主决策，记录于此）。默认 `line-clamp-2` 折叠；按钮带 `aria-expanded` 与 `aria-controls`，展开区 id 为 `memory-content-${memory.id}`（记忆 id 派生，页面内全局唯一）。短内容不渲染按钮。折叠态保持原列表密度。
4. **`project_id` 条件链接（P31 #5）**：经核实项目详情路由为 `/codesets/[id]`（`codesets/_components/codeset-card.tsx:79` 等），仅当 `project_id` 存在时渲染 `<Link href={/codesets/${project_id}}>`，可见文本走 `tack.memory.projectShortLabel`（`{id}` 为前 8 位），aria-label 走 `tack.memory.viewProject`。
5. **删除确认与焦点管理（P31 #6）**：行内双按钮改为共享 `ConfirmDialog`（页级单实例）。描述文案含目标记忆标题，空标题回退 `untitled`。pending 期间确认键 loading/disabled（复用组件能力）。焦点回退用 trigger ref + `requestAnimationFrame` 局部实现：打开时记录触发按钮，取消或删除成功关闭后若按钮仍 `isConnected` 则 `focus()`，未重写 Dialog。另修复了原 `run()` 模式在 promote 失败时产生未处理 rejection 的问题（`runPromote` 增加 catch 兜底，错误反馈仍由 mutation `onError` toast 负责）。
6. **搜索与筛选移动端体验（P31 #7）**：手写 search input 换为共享 `SearchInput`，清除按钮使用本地化 `clearLabel`（`tack.memory.clearSearch`）。三组 facet 组（Scope/Kind/Source）在移动端 `overflow-x-auto` 横向滚动，`lg:` 断点恢复侧栏纵向分组；各组加 `role="group"` + 本地化 aria-label。Clear filters 文案 `tack.memory.clearFilters` 含活动筛选数量 `{count}`。
7. **i18n 收编**：页面所有可见文案、toast、aria-label、empty/error 文案全部收进 `tack.memory.*`（复用 `common.retry`/`common.cancel`/`common.notAvailable`），含计数单复数（`countOne`/`countAll`/`countFiltered`）、项目短链接可见前缀（`projectShortLabel`）、promote pending 文案（`promoting`）。`tack.memory` key set 重构为 44 个 key，六语言完全一致且值非空；已核实 `tack.memory.*` 仅本页消费，移除旧 key（`allProjects`/`allTypes`/`confirmedOf`/`empty`/`search`/`subtitle`/`subtitleTail`）无其它引用。

## 验收标准逐项对应

| 验收项 | 落点 | 测试 |
|---|---|---|
| 300 条上限提示且诚实口径 | `page.tsx` 页首 `limitNotice` | “始终展示单次请求 300 条上限提示，且不宣称截断” |
| `formatDate(created_at, locale)` + fallback | `MemoryRow` `createdLabel` | “记忆行日期走 formatDate…非法值回退 notAvailable” |
| 长内容展开/收起 a11y | `MemoryRow` disclosure | “长内容默认折叠…短内容无按钮” |
| `project_id` 条件链接（含可见前缀 i18n） | `MemoryRow` `<Link>` + `projectShortLabel` | “project_id 存在时渲染项目详情链接，缺失时不渲染”（断言 href、aria-label、可见文本） |
| ConfirmDialog + 焦点回退 + 不调 `window.confirm` | 页级 `ConfirmDialog` + trigger ref | “删除走 ConfirmDialog…焦点回退触发按钮”、“删除确认调用 deleteAnyMemory，pending 期间确认键禁用” |
| SearchInput + 本地化 clearLabel | aside 顶部 | “SearchInput：searchbox 过滤列表，本地化清除按钮重置搜索” |
| facet 移动横滚 + Clear filters 计数 | aside 三组 facet | “facet 过滤生效，Clear filters 展示活动数量并重置”（结构类样式由 class 落地） |
| query error 可重试 ErrorState | 保留 T1-D 行为 | “query 失败显示可重试 ErrorState 而非假空态” |
| promote 成功/失败反馈 + pending 本地化文案 | `promoteMutation` toast + `promoting` key | “promote：pending 显示本地化 promoting 文案（不硬编码 ...），成功/失败 toast” |
| 英文计数单复数 | `countOne`/`countAll`/`countFiltered` | “仅 1 条记忆时英文计数为 1 memory 而非 1 memories” |
| i18n 六语言同构 | messages 六文件 | key-set 校验脚本（见下） |

## 实际运行的命令与结果

- `git status --short --branch` / `git log -1 --oneline --decorate`：分支正确，HEAD `729e5f4`；仅 Codex 既有 `commands.md` 改动与 untracked `prompts/`。
- `npm run test -- src/__tests__/tack/memory-page.test.tsx`：11/11 通过（v2 复跑）。
- `npm run test -- src/__tests__/tack`：7 个文件 65/65 通过（v2 复跑）。
- `npm run typecheck`（`tsc --noEmit`）：通过，无输出（v2 复跑）。
- `npm run lint -- --file "src/app/(dashboard)/tack/memory/page.tsx" --file src/__tests__/tack/memory-page.test.tsx`：✔ No ESLint warnings or errors（v2 复跑）。说明：项目 lint 脚本是 `next lint`，`npm run lint -- <files>` 不是其支持的按文件形式，改用 `next lint --file` 参数。
- `git diff --check`：通过（v2 复跑）。
- 六语言 key-set 校验（Node 脚本比对 `tack.memory`）：en=44, zh=44, zh-TW=44, ja=44, ko=44, ru=44，key 完全一致、无空值，输出 `KEY-SET OK`（v2 复跑）。

## Codex 审计缺陷修正（v2）

Codex 独立审计 v1 后发现 3 处缺陷，K3 已全部修正：

1. **英文单数计数错误**：v1 `countAll` 为 `{count} memories`，1 条时显示 `1 memories`。因 `src/lib/i18n.tsx` 仅做 `{var}` 替换、不支持 ICU plural，新增 `countOne` key（en：`{count} memory`；非英文给本地化单数/通用表达），`page.tsx` 在 `filtered.length === memories.length && filtered.length === 1` 时使用；新增测试钉住 `1 memory` 且不出现 `1 memories`。
2. **项目短链接可见前缀未 i18n**：v1 可见文本硬编码 `proj {id}`。新增 `projectShortLabel` key（`{id}` 为 project_id 前 8 位），可见文本改走 `t('tack.memory.projectShortLabel', { id })`；aria-label 继续用 `viewProject`；测试断言可见文本。
3. **promote pending 硬编码 `...`**：新增 `promoting` key（如 en `Promoting…`），pending 时显示本地化文案；测试覆盖 pending 文案出现且不再存在名为 `...` 的按钮。

修正后 key 数 41 → 44，页面测试 10 → 11 条，全部自检复跑通过（结果见上节）。

## 已知风险 / 回滚方案

- 长内容阈值 160 字符/含换行为本批自主决策，已在页面常量 `LONG_CONTENT_THRESHOLD` 与测试钉住；如需调整只改一处常量。
- facet 移动端横滚为纯 class 级改动（`overflow-x-auto` + `lg:` 恢复），桌面布局不变；视觉验收以 Codex 审计为准。
- `tack.memory` 旧 key 已移除并核实仅本页消费；若审计发现其它引用，回滚方式为 `git checkout 729e5f4 -- messages/ src/app/(dashboard)/tack/memory/page.tsx src/__tests__/tack/memory-page.test.tsx` 即可整批还原，不涉及共享件与配置。
- 焦点回退依赖 `requestAnimationFrame` + `isConnected` 守卫；删除成功后行可能因 invalidate 卸载，守卫下焦点由浏览器自然处理，不会抛错。

## 声明

本批未部署、未启动/停止任何服务、未触碰 `:3000`、未动 main，未做任何 git 写操作（commit/push/merge/rebase/切分支）。

## Codex 终审补充

Codex 在 K3 v2 完成后复跑提交前门禁：

- `git diff --check`：通过。
- `npm run test -- src/__tests__/tack/memory-page.test.tsx`：11/11 通过。
- `npm run test -- src/__tests__/tack`：7 个文件 65/65 通过。
- `npm run typecheck`：通过。
- `npm run lint -- --file "src/app/(dashboard)/tack/memory/page.tsx" --file src/__tests__/tack/memory-page.test.tsx`：目标文件无 warning/error。
- 六语言 `tack.memory` key-set：各 44 key，同构且无空值。
- `npm run check`：196 个测试文件、1115 条测试全部通过；lint 仅既有无关 warnings。
- `npm run build`：production build 通过，34/34 static pages，`/tack/memory` 7.26 kB。

终审结论：T6-D 可提交；仍未部署，未触碰 `:3000`，main/origin-main 未动。
