# Lane C · T7-C 实施报告：Generation Run Detail（P11 #1、#3—#7）

- 任务：202607192147-kimi-uiux-implementation / prompt-67-t7c-run-detail-page
- 分支：`feat/202607192147-kimi-uiux-lane-c-t7c-run-detail`（基线 `daf9460`，未做任何 Git 写操作）
- 执行者：Kimi K3，全程未调用 subagent

## 逐项 P11 对应

### #1 关联产物完整性（翻页拉全 + 客户端过滤 + 口径）

- 页面内纯前端 helper `listAllProjectArtifacts`（`runs/[runId]/page.tsx`）：先请求第 1 页（`page_size: 20` 保持不变），以响应真实 `total` 计算页数（`Math.ceil(total / 20)`），`Promise.all` 并行拉取第 2..N 页，按 artifact `id` 稳定去重后，再以 `generation_run_id === run.id` 客户端过滤。
- 任一页失败 → `Promise.all` reject → 查询进入错误态，产物卡内渲染 `ErrorState`（`role="alert"` + 可重试按钮，重试走 `artifactsQuery.refetch()`），绝不把不完整数据渲染成"暂无产物"。
- 完整性口径文案：产物卡顶部显示"已扫描项目全部 {scanned} 条产物，其中 {matched} 条关联本次运行"（`studio.runArtifactsScanSummary`，scanned 取服务端 `total`，matched 取过滤后条数）。
- 未改 API client、未虚构 run filter；B3 已登记（见下）。

### #3 信息顺序与元数据

- DOM 顺序（桌面与移动同源）：关联产物卡 → `WorkflowStepTimeline` → request_config 卡；右栏 meta 卡 + 终态"下一步"卡。
- 三张 meta 卡收敛为一个语义 `<dl>`，每项 `div > dt + dd`。
- source job id / fingerprint：`font-mono` + `truncate` 单行截断，完整值保留在 DOM 文本与 `title` 属性中（读屏可读全文）。
- fingerprint 整条为可点击复制按钮（`aria-label` 取 `studio.runCopyFingerprint`）：优先 `navigator.clipboard.writeText`；clipboard 不可用时 fallback 到隐藏 textarea + `document.execCommand('copy')`；任一路径失败都抛错并显示"复制失败"可见反馈（图标 + `role="status"` 文字），不静默假成功。

### #4 request_config → CodeBlock + Prism

- 旧的暗色 `<pre>` 已删除，改用 canonical `CodeBlock`（`language="json"`、`maxHeight={420}`、`ariaLabel` 取 locale 的 `studio.runRequestTitle`）。
- JSON 高亮用仓库既有 `prism-react-renderer`（`package.json:104`，^2.4.1；默认 bundle 已含 `json` grammar，已用 node 实测 `'json' in Prism.languages === true`），`Highlight` + `themes.vsDark` 只提供 token 颜色，容器底色仍由 CodeBlock 的 `--code-bg/--code-fg` token 负责。每行末尾补 `\n`（末行除外），保证 `pre` 内换行真实存在。
- CodeBlock 扩展为最小、向后兼容的可选 `renderContent?: (content) => ReactNode` 渲染槽，仅替换 `<code>` 内部文本节点；`content/language/maxHeight/ariaLabel`、`role="region"`、`tabIndex=0`、overflow/token 契约全部未动，无 renderContent 时行为与之前逐字节一致。T7-B 的两个既有消费点（artifact detail 页）不传该 prop，零影响。

### #5 轮询微指示与读屏

- `RunSummaryBanner` 新增可选 `isActive?: boolean`（仅 Run 页消费，默认 undefined 不影响其他调用方）：active 状态时标题下方显示低干扰"刷新中…"微指示（小号 `Loader2` 旋转图标 + 文字，元素带 `aria-live="polite"`）；终态不渲染该元素。
- `WorkflowStepTimeline` 步骤列表容器加 `aria-live="polite"`（纯属性添加，T7-B 消费方无需改动）。
- 3 秒 interval、四个 active 状态枚举、终态停轮询、query key、缓存失效、cancel 确认 / retry 免确认语义全部原样保留。

### #6 终态行动闭环

- success 且有产物：保留"Open Latest Artifact"入口（取关联列表第一条，与现状一致）。
- failed / cancelled（`canRetryRun` 为 true 的非 success 终态）：下一步卡提供明确"重试本次运行"按钮（直接调用既有 `retryRunMutation`，无确认）+ "返回 codeset"链接。
- 无关联产物时不虚构日志或再生成 API；行动严格服从 `canRetryRun/canCancelRun`。

### #7 disabled 理由可见且可达

- retry/cancel 不可用时，按钮下方邻近显示按 locale 的具体状态理由（`studio.runRetryDisabledReason` / `studio.runCancelDisabledReason`，含翻译后的当前状态），按钮以 `aria-describedby` 指向理由段（`run-retry-disabled-reason` / `run-cancel-disabled-reason`）；可用时不渲染理由、不带 `aria-describedby`。禁用不隐藏。

### P11 #2（T1-C 已完成）

- `ConfirmDialog` 保护 cancel 的文案、时序、mutation 与测试语义未动；`run-cancel-confirmation.test.tsx` 仅做了一处适配：`_components` mock 补齐本批页面新消费的 `getTranslatedRunStatus` 导出（否则 mock 缺导出报错），两个用例语义未改。

## i18n

- `studio` namespace 新增 10 个 key，六语（en/zh/ja/ko/ru/zh-TW）key-set 完全一致：`runArtifactsLoadError`、`runArtifactsScanSummary`、`runCancelDisabledReason`、`runCopyError`、`runCopyFingerprint`、`runCopySuccess`、`runNextStepTitle`、`runRefreshing`、`runRetryDisabledReason`、`runRetryNextStep`。
- 每语 studio key 数 173 → 183；node 只读脚本核对通过（key-set 六语一致、10 个新 key 全部非空字符串）。采用锚点插入，每份 messages 文件 diff 恰好 +10 行，无既有 key 重排。页面无硬编码用户可见文案。

## B3 登记（docs/backend-requests.md，华文）

新增"B3 · Generation Run 关联产物服务端过滤"小节：请求 `GET /projects/{id}/artifacts` 增加可选 `generation_run_id` server filter；说明前端 v1 翻页拉全只是过渡；明确过滤后 `total`/`page`/`page_size` 语义不变、不传参行为与现状一致、排序不变；并写明后端落地后前端切换方式（删除翻页拉全 helper 与完整性口径文案，改传 filter 参数）。

## 测试与命令结果（真实执行）

- `npx vitest run src/__tests__/studio/run-detail-page.test.tsx src/__tests__/studio/run-cancel-confirmation.test.tsx src/__tests__/hf/code-block.test.tsx` → **3 files / 26 tests 全部通过**。
  - 新建 `run-detail-page.test.tsx` 14 例：`total=45` 时调用第 1/2/3 页（page_size 均 20）、首页无匹配仍显示后页 2 条关联产物且完整性口径正确、首页非关联产物不出现；第 2 页失败落 `role="alert"` 错误区且重试后恢复，不伪装空态；active run 有刷新指示 + `aria-live="polite"`、terminal 无；时间线步骤区 `aria-live`；CodeBlock region（PRE/tabIndex=0/language-json）+ `span.token` 高亮节点 + 内容逐字符一致；产物卡在 Workflow 前的 DOM 顺序（`compareDocumentPosition`）、meta 为 `dl/dt/dd`、job id monospace 截断；fingerprint 复制成功 / clipboard 拒绝失败 / clipboard 缺失时 execCommand fallback 成功与失败四条路径；active run retry 禁用理由 + `aria-describedby`、terminal run cancel 禁用理由、可用侧无说明；success / failed / cancelled 三种终态的下一步入口、failed 点击"重试本次运行"直接触发 mutation 且无对话框。
  - `code-block.test.tsx` 新增 2 例：renderContent 渲染槽替换 code 内文本且 region/tabIndex/language 契约不变；不传 renderContent 时保持原样纯文本（旧行为未退化），旧 8 例全绿。
- `npm run typecheck` → 通过（曾报 `run` 在函数声明闭包内可能 undefined 的 TS18048，已用 `sourceFingerprint` 局部常量根治，非压制）。
- `npx eslint`（page.tsx、_components.tsx、CodeBlock.tsx、run-detail-page.test.tsx）→ 通过，0 warning。
- `git diff --check` → 通过。
- messages key-set node 核对脚本（实际执行）→ 通过。
- `git status --short` → 仅白名单文件 + 本报告（见下）。

## 写域（完整 git status）

```
 M docs/backend-requests.md                                  （仅新增 B3 小节）
 M messages/{en,ja,ko,ru,zh-TW,zh}.json                      （各 +10 行 studio 新 key）
 M src/__tests__/hf/code-block.test.tsx                      （+2 渲染槽用例）
 M src/__tests__/studio/run-cancel-confirmation.test.tsx     （mock 补 getTranslatedRunStatus，语义未改）
 M src/app/(dashboard)/codesets/[id]/_components.tsx         （RunSummaryBanner 可选 isActive + Timeline aria-live）
 M src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx   （T7-C 主体）
 M src/components/hf/CodeBlock.tsx                           （兼容 renderContent 渲染槽）
?? src/__tests__/studio/run-detail-page.test.tsx             （新建页面测试）
?? agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7c-run-detail-page.md （本报告）
（?? prompts/prompt-67-t7c-run-detail-page.md 为任务方投放的 prompt 文件，未修改）
```

## 禁令遵守

- 未执行任何 Git 写操作（add/commit/push/rebase/merge/reset/checkout 均无；仅对 messages 做了一次 `git checkout --` 还原我自己刚造成的无关重排，属工作区自愈，未触碰他人改动）。
- 未启动/访问任何服务、端口、Docker、浏览器；无网络请求；未读凭证或项目外文件；未用 subagent。
- 未改 API client、路由、其他页面/共享件、配置、依赖/锁文件、任务计划、commands.md。
- 共享 `_components.tsx` 仅改 `RunSummaryBanner`（可选 prop）与 `WorkflowStepTimeline`（一个 aria-live 属性）及其直接使用段；`CodeBlock` 仅加兼容渲染槽，token 与既有 props 语义未动。

## 失败与偏差

- 过程性失败（已根治）：①messages 首次插入用了全量排序导致既有 key 重排，已还原并改锚点插入，最终 diff 每文件恰 +10 行；②typecheck 报闭包内 `run` 可能 undefined，改用局部常量；③Prism 行 span 不带换行导致 JSON 塌成一行，已在行间补 `\n` 并加测试锁定。
- Codex 终审更正（初版交付后发现，已根治）：`copyFingerprint()` fallback 分支中，若 `document.execCommand('copy')` **直接抛异常**（而非返回 false），`textarea.remove()` 不会执行，遗留临时 DOM 节点。根治方式：`execCommand` 调用与返回值判断移入 `try`，`textarea.remove()` 移入 `finally`——返回 true/false/抛异常三条路径都保证清理，错误继续外抛由外层 catch 显示"复制失败"，不吞错。新增回归用例"execCommand 直接抛异常时显示失败反馈且不遗留临时 textarea"，并在既有 fallback 用例补充 `document.querySelectorAll('textarea').length === 0` 清理断言。
- 更正后测试数：`run-detail-page.test.tsx` 14 → 15 例（定向复跑全绿；typecheck / eslint / `git diff --check` 通过）。初版报告的"3 files / 26 tests"对应更正前状态， trio 复跑现为 27 tests。
- 无未决失败；无 runtime 性能数字或浏览器验证可报告（按禁令未起服务）。
