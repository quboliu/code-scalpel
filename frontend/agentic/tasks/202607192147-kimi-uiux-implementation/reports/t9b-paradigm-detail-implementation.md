# T9-B / P20 范式详情（仅桌面）— 实施报告

- worktree：`code-scalpel-wt-uiux-b-t9b-paradigm-detail-r2`
- branch：`feat/202607192147-kimi-uiux-lane-b-t9b-paradigm-detail-r2`（实施前已核验，非此分支不动手）
- 基线：`0a3ed2aecdc1740a0b4c278f18185f7d7614dde6`
- 范围：desktop-only；未新增任何移动端断点、抽屉或专属移动交互（评审 P20 #6 移动专项按用户指示不实施，见"风险与偏差"）。
- 条目归属：评审 §P20 实施表 #1/#2/#4/#5/#6 归 T9-B（#3 归 T1-C 已落地、#7=B13 后端登记不实施，见 `06-kimi-implementation-plan.md` §1.3 P20 行）。

## 一、源码事实核对（实施前已逐条读源码确认）

1. `detail-page.tsx`（改前 376 行）：三查询并行（`api.paradigms.get`/`listVersions`/`fetchLinkedAssets`）；冻结按钮 `onClick={() => freezeMutation.mutate()}` **无确认**（改前 `:253`）；`ParadigmMarkdown` 显式传 `className="max-w-none"`（改前 `:182`）；owner 操作区为 aside 第三张卡（元信息、反链之后）；旧版回看仅靠头卡 10px `viewingVersion` 徽章；`History` 图标已导入但未使用。
2. `ParadigmEditForm.tsx`（改前 88 行）：四字段为本地 `useState`，未向外暴露 dirty；无 autoFocus；错误块无 `role="alert"`。
3. `ConfirmDialog`（`src/components/hf/ConfirmDialog.tsx`）真实契约：`open/title/description?/confirmLabel/cancelLabel?/danger?/pending?/onConfirm/onCancel`；pending 期间屏蔽 ESC/overlay/X/取消键；确认键每次点击只调一次 onConfirm、**不自动关闭**（关闭由调用方在 mutation 回调中做）。本批按契约消费，未改共享件。
4. 冻结版本号口径：`openapi/openapi.yaml:348` "version_no 在当前范式内自增"；`currentParadigmVersionNo`（`paradigm-ui.ts:16-26`）语义是"当前正文对应的版本号"（正文与最新冻结版一致时=latest.version_no，否则 +1）。因此新冻结版号 = 既有冻结版最大号 + 1，在两种情形下都等于 `currentVersionNo + 1`；本批直接以 `max(version_no)+1` 计算（空列表=1），并在版本列表加载中禁用冻结按钮，避免对话框虚报号码。
5. dirty 保护先例：`src/modules/diagram-sets/pages/detail-page.tsx`（T7-J #3）= `beforeunload` + 页内离开 `ConfirmDialog` 双保护；本批沿用同一语言，另加 document 捕获相锚点拦截（本页无"返回列表"页内链接，侧栏导航在页组件之外，只能在 document 层拦截）。
6. i18n 现状：`paradigms.detail` 段仅 zh/en 存在，ja/ko/ru/zh-TW 整段缺失（既有缺口，含 `actions.cancel` 等）；按 T8-K 既定契约"只加本批 key、不回填既有缺失"，本批 9 个新键六语严格同构，其中取消键自带 `confirmCancel`，不依赖四语缺失的 `actions.cancel`。
7. `ui/Input` 为 `React.forwardRef` 且透传原生 props（`autoFocus` 可用）；`ui/Skeleton` 的 `animate-pulse` 与 `ui/dialog` 动画为共享件，不在本批白名单（见"风险与偏差"）。

## 二、逐条对应（评审 P20 实施表 #1/#2/#4/#5/#6）

### #1 冻结 ConfirmDialog + owner 操作区上移

- 冻结按钮改为 `onClick={() => setFreezeConfirmOpen(true)}`；新增 `ConfirmDialog` 实例：`title=freezeConfirmTitle`、`description=freezeConfirmDescription {version: nextFreezeVersionNo}`（"将以当前正文创建冻结版本 v{N+1}"口径，见事实 4）、`pending={freezeMutation.isPending}`（在途防误取消，共享件行为）；成功/失败均关闭对话框（成功 toast `freezeSuccess`、失败 toast 错误message，既有行为不变）。非 danger——冻结是新增版本、非破坏操作。
- 冻结按钮另加 `versionsQuery.isLoading` 禁用（仅在版本列表首载窗口，保证对话框内版本号不虚报）；`disabled={editing}` 既有保留。
- owner 操作区整张卡上移为 **aside 首卡**（元信息卡、反链卡之前）；非 owner 仍不渲染（DOM 中不存在）。
- 测试：弹窗出现且文案含 `"version":3`、确认才调 `freezeVersion`；取消不调；`compareDocumentPosition` 断言操作区在元信息之前。

### #2 旧版回看显性提示条

- 移除头卡 10px `viewingVersion` 徽章（`viewingVersion` key 留在 zh/en 中未删，无消费者后属无害残留）；正文上方新增 `role="status"` 横幅：accent 左边框 + `--cs-paradigm-soft` 底 + `History` 图标（启用改前闲置的导入）+ 文案 `viewingVersionBanner {version, current}`（"正在查看 v{N}（当前为 v{current}）…只读快照"）+ 「回到当前」按钮（`setSelectedVersionId('current')`）。`role="status"` 使读屏可感知回看状态变化；横幅 `max-w-[820px]` 与正文同宽。对比度沿用既有 badge 同款 `--cs-accent-text` on `--cs-paradigm-soft` 组合。
- 版本消失自动回落 current 的既有 `useEffect` 兜底未动。
- 测试：初始无 `role="status"`；Select 切到旧版后横幅出现且正文换为旧版 markdown、文案含版本号；点「回到当前」横幅消失、正文回当前。

### #4 正文 `max-w-[820px]` + 编辑态焦点管理

- `ParadigmMarkdown` 的 `className` 由 `max-w-none` 改为 `max-w-[820px]`（组件 className 契约未动），与 P07/P16 阅读器行长语言一致；页面级双栏 `lg:grid-cols-[minmax(0,1fr)_320px]` 与 aside sticky 不变。
- 焦点：正文容器 `<div ref={bodyTopRef} tabIndex={-1} className="py-6 focus:outline-none">`；进入编辑由表单首字段 `autoFocus`（title Input）；`useEffect` 监听 `editing` true→false（保存成功/取消/放弃确认）后 `bodyTopRef.current?.focus()` 回正文顶部。
- 测试：markdown mock 断言 className 含 `max-w-[820px]` 且不含 `max-w-none`；进入编辑 `document.activeElement` 为 title 输入框；取消后 `activeElement` 为 `[tabindex="-1"]` 容器。

### #5 编辑 dirty 保护（dirty 计算落表单内）

- `ParadigmEditForm` 新增**可选** `onDirtyChange?: (dirty: boolean) => void`（向后兼容，不传可正常用）：表单内以 `(title/summary/applicability/bodyMarkdown)` 与 `paradigm` 初值**逐字段比对**（唯一同时知道初值与现值的组件），`useEffect` 在 dirty 变化时上报。还原回初值即回到干净。
- 页面持有 `editDirty`，`unsavedActive = editing && editDirty` 时三层保护：
  1. `beforeunload`（刷新/关闭/硬跳，与 diagram-sets 同款 handler）；
  2. document 捕获相点击拦截站内 `a[href]`（侧栏/反链等一切站内导航）：排除默认已阻止、非左键、修饰键、`target=_blank`、`download`（导出 .md 的程序化锚点因此放行）、跨域、同 path+search；命中则 `preventDefault + stopPropagation` 并弹确认，确认后 `router.push(href)`；
  3. 取消编辑按钮：dirty 时先弹确认（`kind:'discard'`），确认才 `updateMutation.reset() + setEditing(false)`；干净时直接退出、无弹窗（不降级既有行为）。
- 两个语境共用一个 `ConfirmDialog`（`unsavedTitle/unsavedDescription/unsavedConfirm`，`danger`——放弃修改是数据丢失操作，沿用 diagram-sets `leave*` 语义）。版本 Select 编辑中本已 `disabled`，编辑态切版本不可达，无需额外分支。
- 保存成功路径不弹确认（`editing` false 后 `unsavedActive` 为 false），既有 toast/invalidate 不变。
- 测试：表单级 4 条（dirty 逐字段计算 true/false 还原、可选 prop 兼容、autoFocus、error `role="alert"`）；页面级 5 条（dirty 取消先确认且表单保留、反悔后内容不丢、beforeunload dirty 拦截/干净放行、dirty 拦截反链导航确认后 `router.push('/codesets/c-1')`、干净时导航不拦截）。

### #6 移动操作区前移 — 不实施（用户指示）

用户明确"不做移动端专项：不得新增移动端断点、抽屉或专属移动交互"。桌面侧的高频动作可达性已由 #1（操作区上移 aside 首卡）覆盖；`<lg` 下 aside 原样堆叠在正文之后，保持改前行为，不降级。

## 三、a11y / 状态覆盖小结

- 键盘：对话框全部走共享 `ConfirmDialog`（Radix focus trap/ESC/焦点归还）；表单为原生 input/textarea/button，Tab 序自然；「回到当前」为原生 Button。
- 焦点：进入编辑 → title 首字段；退出编辑 → 正文顶部 `tabIndex={-1}` 容器；对话框开关焦点由 Radix 管理。
- ARIA：回看横幅 `role="status"`；表单错误块补 `role="alert"`（与 T1-C 反链 ErrorState 的 alert 语言一致）；版本 Select `aria-label` 既有保留；两个 ConfirmDialog 的 title/description 由 Radix 自动关联。
- 对比度：新增横幅复用既有 badge 的 accent 配色组合（`--cs-accent-text` on `--cs-paradigm-soft`），未引入新色。
- reduced-motion：反链行 `transition-all`、KindIcon `transition-colors`、ExternalLink `transition-transform + hover 位移` 均补 `motion-reduce:transition-none`（位移另补 `motion-reduce:group-hover:translate-x-0`）。共享件 `ui/Skeleton animate-pulse`、`ui/dialog` 动画不在白名单，未动（见风险）。
- loading/error/empty：页级骨架、not-found/error 块、反链 loading 双骨架/ErrorState 重试/空态文案全部既有保留，未降级。

## 四、白名单 diff 清单

| 文件 | 变更 |
| --- | --- |
| `src/modules/paradigms/pages/detail-page.tsx` | #1 冻结 ConfirmDialog（`nextFreezeVersionNo` 口径）+ 操作区上移 aside 首卡 + 冻结按钮加载中禁用；#2 `role="status"` 回看横幅（替代头卡徽章）；#4 `max-w-[820px]` + `bodyTopRef` 焦点回退；#5 `editDirty` 持有 + beforeunload + 站内锚点捕获拦截 + 取消编辑确认 + 两个 ConfirmDialog 实例；反链行 reduced-motion 降级 |
| `src/modules/paradigms/components/ParadigmEditForm.tsx` | 可选 `onDirtyChange` prop（表单内逐字段 dirty 计算 + useEffect 上报）；title `autoFocus`；错误块 `role="alert"` |
| `src/__tests__/paradigms/detail-page-t9b.test.tsx` | 新增，12 条页面级用例（mock 模式沿用既有 backlinks 测试，另加 `useRouter`/`next/link` mock） |
| `src/__tests__/paradigms/paradigm-edit-form.test.tsx` | 新增，4 条表单级用例 |
| `src/__tests__/paradigms/detail-page-backlinks-error.test.tsx` | 仅 `next/navigation` mock 补 `useRouter`（页面新增 useRouter 调用），断言逻辑未动 |
| `messages/{zh,zh-TW,en,ja,ko,ru}.json` | 各加同 9 个 key（见下），python 解析验证合法、六语同构、无占位 |

未触碰：共享 `ConfirmDialog`/`ErrorState`/`ui/*`、API/路由/`next.config.js`/全局 CSS/配置/Docker/锁文件、其它 T9 文件、`ParadigmEditGate`（系统范式编辑确认保持原 radix dialog，不在本批条目）、main 分支。未做任何 git mutation。

## 五、i18n 键（六语严格同构，均置于 `paradigms.detail`）

`freezeConfirmTitle` / `freezeConfirmDescription {version}` / `freezeConfirmLabel` / `confirmCancel` / `viewingVersionBanner {version,current}` / `backToCurrentVersion` / `unsavedTitle` / `unsavedDescription` / `unsavedConfirm`

- ja/ko/ru/zh-TW 四文件原本**没有** `paradigms.detail` 段（既有缺口，非本批造成）；本批在其中新建仅含上述 9 键的 `detail` 段，未回填任何既有缺失键（T8-K 既定契约）。
- 占位扫描：9 键 × 6 语无空串、无 key 直通、无 TODO/placeholder 字样（脚本断言通过）。
- 备注：zh/en 中 `viewingVersion` 旧键随徽章移除后无消费者，保留未删（避免越界清理）。

## 六、测试结果（实跑）

- `vitest run src/__tests__/paradigms src/__tests__/hf`：**20 文件 186 用例全部通过**（含新增 16 条：页面 12 + 表单 4；既有 backlinks 错误态用例原样通过）。
- `npm run typecheck`（tsc --noEmit）：**通过**，无输出。
- `git diff --check`：**通过**。
- eslint（4 个变更/新增 ts/tsx 文件）：**通过**，exit 0。
- 全量 `vitest run`（1460 用例 / 218 文件，实跑 3 次）：本批相关全部通过；每次有 1—8 条失败，**全部落在** `src/__tests__/diagram-sets/diagram-sets-list-uiux.test.tsx`（分页累积用例）与 `src/__tests__/studio/loadFailureNoOverwrite.test.tsx`（自动保存计时用例）两个文件——二者单独反复跑均通过（8/8、2/2），为全量并发下的计时型 flaky。前者 mock 了 paradigms 相关模块、不 import 本批任何文件；后者仅以 `zh.json` 喂 `NextIntlClientProvider`，本批 9 键为纯增量。判定与本批无关，未改动这两个白名单外文件。
- 环境说明：本 worktree 无 node_modules 且无网络；`package.json`/`package-lock.json` 与主 checkout 逐字节一致（md5 核验），故以符号链接复用同 repo 相邻 worktree 的 node_modules 跑测试，未安装任何新依赖、未触网。

## 七、风险与偏差

1. **P20 #6 未实施**（移动操作区前移）：用户明确排除移动端专项；桌面可达性已由 #1 覆盖。若后续回补，需另立批次。
2. **浏览器前进/后退（popstate）不拦截**：App Router 无可靠的 popstate 拦截手段（history 陷阱会与 Next 路由状态互踩，且确认离开后会遗留失效历史条目）；本批保护面 = beforeunload（硬离开）+ 站内锚点捕获拦截（侧栏/页内 Link）。浏览器后退导致离开编辑时无确认——与 diagram-sets 先例同级，属已知限制。
3. **共享件 reduced-motion 未覆盖**：`ui/Skeleton` 的 `animate-pulse`、`ui/dialog` 进出场动画无 motion-reduce 降级；两者均为共享件、在白名单外，登记待共享件 owner 批次处理。本批页内自有的过渡已全部降级。
4. **四语 detail 段既有缺失**：ja/ko/ru/zh-TW 的 `paradigms.detail`/`actions`/`fields` 既有键缺失会让该页在这些语言下显示原始 key（改前即如此，本批新键不受影响——已六语补齐）。
5. 冻结确认对话框的版本号依赖版本列表已加载（加载中禁用冻结按钮）；`version_no` 自增口径以 openapi 描述为准，若后端实际行为偏离（如正文未变时不创建新版本），仅影响提示文案数字，不影响功能。

## 八、回滚

按"四、白名单 diff 清单"逐文件 `git checkout -- <path>`；两个新测试文件与六语 9 键删除即可；无跨模块耦合、无 schema/配置变更。
