# Lane C · T7-B 实施报告：Codeset Artifact Detail（P08 #1、#3—#8）

- **任务**：T7-B · K3 自主实施（prompt-66）
- **车道**：`feat/202607192147-kimi-uiux-lane-c-t7b-artifact-detail`
- **依据**：`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` T7-B 行（P08 #1/#3—#8）；评审文档 P08 章节
- **基线**：集成基线 `3d6ca9c`；`CodeBlock.tsx` / `globals.css`（`--code-bg/--code-fg`）由祖先提交 `40dfe10` 建立，本批零改动

## 一、实际修改文件与 P08 逐项对应

| 文件 | 对应条目 |
|---|---|
| `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`（重写） | #1、#3、#4、#5、#6、#7（调用方） |
| `src/app/(dashboard)/codesets/[id]/_components.tsx`（仅 `FeedbackList`、`StudioTopNav` 两段） | #7（`highlightId`）、#8（badges 换行） |
| `src/__tests__/studio/artifact-detail-page.test.tsx`（新建） | 全部条目的页面级测试 |
| `src/__tests__/studio/artifact-revision-confirmation.test.tsx`（一行适配） | 仅补 `useRouter` mock，行为断言未动 |

白名单外零改动：`CodeBlock.tsx`、`globals.css`、六语 messages、API client、query key、路由、下载文件名、revision workflow 与确认语义均未触碰。

## 二、逐项源码证据

### #1 五查询拆分区加载/错误

`page.tsx`：

- 主 `artifactQuery`：`isError` → 页面级 `ErrorState variant="page"`（`role="alert"` + 重试，调 `artifactQuery.refetch()`）；`!isLoading && !artifact` → 维持既有 `EmptyState`（`studio.artifactMissing`）。
- 血缘区：`lineageQuery.isLoading` → 两条脉冲骨架；`isError` → `ErrorState variant="inline"` + 重试；成功 → 列表/选择器。
- Workflow 卡：`reportQuery.isLoading` → `CardSkeleton`；`isError` → inline `ErrorState` + 重试；成功 → `WorkflowStepTimeline`。
- content tab：`contentQuery` 三态（骨架 / inline 错误块 / CodeBlock 或空内容占位）。
- report tab：`reportQuery` 三态（骨架 / inline 错误块 / `EvidenceCoveragePanel` + CodeBlock 或占位）。
- activity tab：`feedbackQuery` 三态；反馈与修订表单独立于该查询，常渲染。

总 loading gate（五查询 OR）已删除；任何辅助查询失败不再遮蔽 artifact 与其它区块（测试一、二佐证）。

### #3 下载按钮 pending 防重

`page.tsx` 新增 `const [downloadPending, setDownloadPending] = useState<'artifact' | 'report' | null>(null)`；两个 handler 入口 `if (downloadPending) return` 短路，`try/finally` 复位。按钮 `isLoading={downloadPending === 'artifact'/'report'}` 且 `disabled={downloadPending !== null}`（任一下载中两键皆禁）。成功/失败 toast、文件名回退（`${artifactId}.txt`、`${artifactId}-generation-report.md`）、`triggerBrowserDownload` 调用契约原样保留。

### #4 两处 `<pre>` → `CodeBlock`

- 内容区：`contentQuery.data.inline_content` 存在时 `<CodeBlock content={...} ariaLabel={t('studio.artifactContentTitle')} maxHeight={780} />`；无内联内容时改为虚线占位（`studio.artifactContentUnavailable`，EmptyState 语言），不再在暗块里塞灰字。
- 报告区：`<CodeBlock content={reportQuery.data.markdown} ariaLabel={t('studio.reportBodyTitle')} maxHeight={780} />`；空 markdown 走 `studio.reportUnavailable` 占位。
- `ariaLabel` 均为必填、按 locale 取值的既有 key；滚动与 780px 限高保留；`role="region"`、`tabIndex=0` 由 canonical `CodeBlock` 提供（本批未改该组件）。

### #5 血缘选中语义、`aria-current`、窄屏版本选择器

- 当前项：`aria-current="page"` + 蓝色 accent 选中语言（`border-blue-400 bg-blue-50/70`，替代近黑 `border-black`），保留 `studio.lineageCurrentBadge`「当前」徽章（语言化 selected 语义）。
- 列表容器 `max-h-[60vh] overflow-y-auto`，长链列内滚动。
- 窄屏（`<xl`）：`xl:hidden` 的 `ui/Select`（label=`studio.lineageTitle`，选项 `v{version_no} · {title}`），`onChange` 经 `router.push('/codesets/{projectId}/artifacts/{id}')` 切换——URL/路由契约不变；桌面列表 `hidden xl:block`。

### #6 长标识截断 + 键盘可展开

`page.tsx` 本地组件 `TruncatableId`：长度 >24 的标识默认显示 `前 12 字符 + … + 后 6 字符`（保留必要前后缀），旁置原生 `<button aria-expanded>`，点击展开完整值进 DOM、再点收回；完整值不依赖 `title` 悬浮。应用于元数据格的 run id 与父产物 id；短值原样 `break-all font-mono text-xs` 渲染。展开/收起文案复用既有六语 key `tack.memory.showMore`/`showLess`（见第五节说明）。

### #7 `FeedbackList` `highlightId`

`_components.tsx` `FeedbackList` 新增可选 prop `highlightId?: string | null`：仅当 `item.id === highlightId` 的真实匹配存在时，该条目施加 `border-blue-300 bg-blue-50/70 ring-1 ring-blue-200 transition-colors`（可感知、无过度动画）；无匹配项时零高亮；不传 prop 时渲染与旧版逐类一致（调用方零退化，runs 页不使用该组件）。页面侧 `feedbackMutation.onSuccess` 以 `createFeedback` 返回的 `ArtifactFeedback.id` 设置 `highlightedFeedbackId`，invalidate 契约（`['artifact-feedback', artifactId]`）不变。

### #8 `StudioTopNav` badges `<sm` 换行

`_components.tsx` badges 容器改为 `flex w-full max-w-full flex-wrap gap-1.5 sm:w-auto`：`<sm` 独占一行自由换行；`≥sm` 维持原标题右侧紧凑布局（`sm:w-auto` 恢复原宽度语义）。runs 页（P11）同用该组件，其 ≥sm 布局不变。

## 三、测试覆盖与命令结果

新建 `src/__tests__/studio/artifact-detail-page.test.tsx`（11 例）：

1. lineage 单独失败 → 摘要/内容/反馈区正常，`role="alert"` 错误块可重试并恢复；
2. feedback 单独失败 → 内容与血缘正常，错误块不遮蔽表单；
3. 下载 pending → 双键禁用、重复点击只发一次请求、完成后恢复 + 成功 toast + 文件名回退；
4. CodeBlock 语义 → 两个命名 `region`（`PRE`、`tabIndex=0`）、原文保留；
5. 血缘当前项 `aria-current="page"` + 「Current」徽章；窄屏 `Select` 切换触发 `router.push` 既有路由；
6. 长 run id 截断预览（前 12…后 6）、`aria-expanded` 展开/收回完整值；
7. 提交反馈 → 新条目刷新后行级高亮、旧条目不亮；
8. 主 artifact 失败 → 页面级错误 + 重试恢复；
9–11. `FeedbackList` 组件级：`highlightId` 匹配 / 不匹配 / 缺省三态。

`artifact-revision-confirmation.test.tsx` 仅补 `useRouter` mock（页面新增 `useRouter()` 的真实适配），确认语义断言原样，通过。

命令结果（全部实跑）：

- `git diff --check` → 通过（无输出，退出 0）
- `npx vitest run`（三文件）→ **3 文件 20 例全过**（1.38s）
- `npm run typecheck` → 通过（无错误）
- `npx eslint`（三文件）→ 退出 0；1 个**既有** warning（`react-hooks/exhaustive-deps`，`lineage || []` 入 `useMemo` 依赖）——HEAD 版本第 118/124—126 行为同构写法，非本批引入，保持最小改动未顺手清理
- `git status --short` → 见第六节

未运行全量 build／gate（按要求留给终审）。

## 四、可访问性与窄屏处理

- 两个代码面为命名 `role="region"` 地标、`tabIndex=0` 键盘可滚动（canonical `CodeBlock` 契约，测试 4 断言）。
- 血缘当前项 `aria-current="page"` + 本地化「当前」徽章；错误面统一 `role="alert"`；重试按钮为原生 button。
- 长 id 展开按钮原生可聚焦、`aria-expanded` 状态同步，完整值进 DOM。
- 窄屏：血缘折叠为带 label 的原生 `Select` 版本选择器；`StudioTopNav` badges `<sm` 整行换行；元数据格 `sm:grid-cols-2` 不变。

## 五、文案复用说明（未改 messages）

计划要求的「展开/收起」文案在 `studio.*`/`common.*` 无可复用 key；按要求未新增 messages、未硬编码，复用六语皆全的既有 key `tack.memory.showMore`（展开）/`tack.memory.showLess`（收起）。错误块标题复用各区域既有标题 key（`studio.lineageTitle`、`studio.workflowTitle`、`studio.artifactContentTitle`、`studio.reportBodyTitle`、`studio.recentFeedbackTitle`）+ `common.retry`，错误详情由 `ErrorState` 渲染 `error.message`。除此之外无新增用户文案。

## 六、`git status` 全文

```
 M src/__tests__/studio/artifact-revision-confirmation.test.tsx
 M src/app/(dashboard)/codesets/[id]/_components.tsx
 M src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx
?? agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-66-t7b-artifact-detail-page.md
?? src/__tests__/studio/artifact-detail-page.test.tsx
```

（prompt 文件为任务方预置、未修改；本报告文件在写入后亦会出现在 status 中。）

## 七、偏差与风险

- `aria-current` 取值为 `"page"` 而非评审字面 `"true"`：当前项是指向当前页的链接，`page` 为 ARIA 语义正确取值且兼容 AT，特此说明。
- 一处既有 eslint warning（见第三节），非本批引入。
- 未做浏览器/运行时验证（任务禁止）；所有行为结论基于 Vitest/jsdom 测试与静态检查。
- 无其他偏差。
