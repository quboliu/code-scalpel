# Lane C / T6-C1 — `/tack/llm` error / a11y / row-scoped pending 小包报告

**状态：T6-C1 部分完成（partial）。** 本包只交付 error、a11y、行级 pending 与锚点/命名；其余 T6-C 项留给 T6-C2（见文末清单）。

分支：`feat/202607192147-kimi-uiux-lane-c-t6c-tack-llm-page`

## 已交付项

### P30 #1 主配置查询错误（页面级）
- `getConfig` 失败时渲染页面级 `ErrorState`（`role="alert"`），重试调用配置查询的 `refetch`。
- 该分支不渲染任何表单、状态磁贴或默认陈旧值（早退位于主 return 之前）。
- 新增六语言键：`tack.llm.loadErrorTitle` / `tack.llm.loadErrorDescription` / `tack.llm.retry`。
- 位置：`src/app/(dashboard)/tack/llm/page.tsx`（`isConfigError` 分支）。

### P30 #9 tool-routes 分区错误（inline）
- `getToolRoutes` 失败而 `getConfig` 成功时，页面其余部分（generation/embedding/bindings/execution/flags）保持可见。
- Tool Routing 分区渲染 inline `ErrorState`，重试调用 tool-routes 查询的 `refetch`；失败不再被当作空态吞掉。
- 新增六语言键：`tack.llm.toolRoutesErrorTitle` / `tack.llm.toolRoutesErrorDescription`。

### P30 #5 flags 锚点与路由命名
- Feature Flags 分区 `section` 增加稳定 `id="flags"`（经 `ConfigSection` 新增 `id` prop）。
- Agent Routing 与 Tool Routing 各增加可见描述文案（`ConfigSection` 新增 `description` prop，渲染在 header 下方），heading 可访问名保持 `Agent Routing` / `Tool Routing` 不变。
- 新增六语言键：`tack.llm.agentRoutingDescription` / `tack.llm.toolRoutingDescription`。

### P30 #7 switch / select 可访问性
- `ToggleField` 按钮改为 `role="switch"` + `aria-checked` + `aria-label`（原 `aria-pressed` 移除）。
- 布尔功能开关按钮改为 `role="switch"` + `aria-checked` + `aria-label={flag key}`。
- `RouteRow` 的 `select` 增加 `aria-label={label}`，可访问名包含路由/组件标签。

### P30 #10 行级 pending
- binding mutation pending 仅禁用 component key 命中 `bindingMutation.variables` 的行。
- tool-route mutation pending 仅禁用 tool key 命中 `toolRouteMutation.variables` 的行。
- flag mutation pending 仅禁用 `flagMutation.variables?.key` 命中的开关。
- 403 锁定仍整区禁用（T2-F 行为保留，原有测试全绿）。
- binding / tool-route / flags 三个写区附近增加生效范围提示，六语言键：`tack.llm.rowScopeHint`。

## 测试

`src/__tests__/tack/llm-page-permissions.test.tsx` 由 7 个用例扩到 13 个：

- 主配置查询失败 → 页面级 ErrorState，无表单/状态；Retry 后恢复。
- tool-routes 查询失败 → 分区 inline 错误，其余分区可见；Retry 后恢复。
- `ToggleField` 与功能开关暴露 `role=switch` + `aria-checked`；flags 分区 `id="flags"`。
- binding / tool-route / flag pending 均为行级禁用（多行夹具，相邻行保持可用）。
- 既有 403 分区锁定测试未改语义、全部通过（`surfaceControl('flags')` 因角色变化由 `button` 改为 `switch`）。

## 检查结果

- `git diff --check` ✅
- `npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx` ✅ 13/13
- `npm run test -- src/__tests__/tack` ✅ 48/48（7 个文件）
- `npm run typecheck` ✅（`tsc --noEmit` 无输出）

## 遗留：T6-C2 清单（已完成，见下节）

- ~~dirty draft protection / reset~~ → T6-C2 已交付；
- ~~submit dirty gating~~ → T6-C2 已交付；
- ~~field grouping~~ → T6-C2 已交付；
- ~~numeric validation~~ → T6-C2 已交付；
- full inline-English i18n collection → 保留为 T6-C3 唯一遗留项。

---

# T6-C2 — dirty / grouping / validation 小包（已完成）

**状态：T6-C2 完成。** T6-C1 成果全部保留，未回退。

## 变更文件

- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json` / `zh.json` / `zh-TW.json` / `ja.json` / `ko.json` / `ru.json`
- 本报告

## P30 映射

### P30 #2 dirty draft protection / reset
- 新增 `genDirty` / `embDirty` 布尔状态；`updateGenDraft(patch)` / `updateEmbDraft(patch)` 统一置脏并打补丁，覆盖全部可见字段（含 API Key 密文框）。
- `useEffect` 仅在对应 dirty 为 false 时用服务器快照重置草稿——脏草稿不被 refetch 覆盖。
- `resetGenerationDraft()` / `resetEmbeddingDraft()` 恢复最新 `generation` / `embedding` 快照、清空 `api_key` 并清除脏标记；ConfigPanel footer 新增 Reset 按钮（未脏 / pending / locked 时禁用）。

### P30 #3 submit dirty gating
- ConfigPanel 新增 `dirty` / `hasErrors` / `onReset` props；Save 禁用条件 = `pending || locked || !dirty || hasErrors`。
- 有效编辑后 Save 可用；保存成功保持原行为（invalidate + 清 `api_key`），并额外清除脏标记使新快照回流草稿。
- T2-F 403 分区锁定语义未动。

### P30 #4 field grouping
- 新增 `FieldGroup` 组件：`role="group"` + `aria-label` + 可见组标签（避免 fieldset 嵌套）。
- generation：Connection（Provider/Model/Base URL/API Key）+ Runtime（Max Tokens/Temperature/Timeout/Context Window）。
- embedding：Connection（Provider/Model/Base URL/API Key）+ Dimensions（Dimensions/Send dimensions）。

### P30 #6 numeric validation
- 校验规则：`max_tokens` / `context_window_size` / `dimensions` 为 > 0 整数；`temperature` ∈ [0, 2]。
- `NumberField` 新增 `error` prop：内联错误文本（`useId` 关联）、`aria-invalid`、`aria-describedby`；错误存在即阻断提交。

### i18n（仅 T6-C2 新可见文案）
- 新增 8 个键：`save` / `saving` / `reset` / `groupConnection` / `groupRuntime` / `groupDimensions` / `validationPositiveInteger` / `validationTemperatureRange`。
- 六语言键集校验通过：en/zh/zh-TW/ja/ko/ru 的 `tack.llm` 键集完全一致（22 键）、值均非空（脚本断言）。

## 测试（13 → 18）

新增 5 个用例：

1. generation Save：pristine 禁用 → 有效编辑启用 → `max_tokens=0` 禁用 + 可见校验文案 + `aria-invalid`/`aria-describedby`；
2. embedding Save：同上，`dimensions=-1`；
3. 脏 generation 草稿不被 refetch 覆盖；Reset 恢复最新服务器快照并再次禁用 Save；
4. 仅编辑 API Key 即置脏；Reset 清空密文框；
5. generation/embedding 的 Connection/Runtime/Dimensions 组标签可按 `role=group` 名称定位。

适配：403 系列测试的 `trigger()` 对 generation/embedding 先做一次有效编辑再点 Save（dirty gating 下 pristine 不可提交）；锁定判定 helper 语义不变。

## 检查结果

- `git diff --check` ✅
- `npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx` ✅ 18/18
- `npm run test -- src/__tests__/tack` ✅ 53/53（7 个文件）
- `npm run typecheck` ✅（`tsc --noEmit` 无输出）

## 修正循环：保存成功后陈旧快照回退（已修复）

Codex 审计指出 T6-C2 初版 dirty/reset 存在回归风险：水合 effect 依赖 `[generation, genDirty]`，保存成功时 `setGenDirty(false)` 会在 invalidate 的 refetch 返回前，用旧的 `generation` 查询快照立刻回灌草稿，可见字段短暂回退到保存前的值（embedding 同样）。

修复（`src/app/(dashboard)/tack/llm/page.tsx`）：

- 新增 `lastGenSnapshot` / `lastEmbSnapshot` ref，水合只在服务器快照引用真实变化时执行；`genDirty` 翻转本身不再触发回灌。
- 保留语义：脏草稿经得住无关 refetch；Reset 恢复最新服务器快照并清 API Key；保存成功清 API Key 且 Save 保持禁用；refetch 返回更新快照后非脏草稿正常水合到新值；403 分区锁定不变。
- 初版曾把 ref 初始值误置为首个渲染快照，会导致「挂载即命中缓存」时永不水合；已改为 `null` 初始值规避。

回归测试（`src/__tests__/tack/llm-page-permissions.test.tsx`，18 → 20）：

- generation 保存成功后在 refetch 挂起窗口内保持编辑后的 Model 可见（不回退 `gpt-4o`）、API Key 清空、Save 禁用；
- embedding 同等保护（Model）。
- 两个用例已做红绿验证：对旧实现运行均失败（红），修复后通过（绿）。

修正后检查：

- `git diff --check` ✅
- `npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx` ✅ 20/20
- `npm run test -- src/__tests__/tack` ✅ 55/55（7 个文件）
- `npm run typecheck` ✅
- `npm run lint -- --file page.tsx --file llm-page-permissions.test.tsx` ✅ 无警告无错误

## 遗留：T6-C3 唯一项（已完成，见下节）

- ~~full inline-English i18n collection~~ → T6-C3 已交付，无后续遗留。

---

# T6-C3 — inline-English i18n 全量收编（已完成）

**状态：T6-C3 完成。** 页面可见文案全部走 `messages.*.json` 的 `tack.llm`；行为与布局不变。

## 变更文件

- `src/app/(dashboard)/tack/llm/page.tsx`
- `src/__tests__/tack/llm-page-permissions.test.tsx`
- `messages/en.json` / `zh.json` / `zh-TW.json` / `ja.json` / `ko.json` / `ru.json`
- 本报告

## 收编范围

- toast 与 fallback 错误：generation/embedding/flag/bindings/tool-route 五组保存文案；flag 成功 toast 改用插值 `t('tack.llm.toastFlagUpdated', { key })`。
- PageHeader 加载/主页描述；状态磁贴四个标签与 `unbound` 回退。
- 表单标题、badge（configured/missing key）、全部字段标签、密文框 placeholder。
- Agent Routing / Execution / Tool Routing 标题、providers 计数（`{count}` 插值）、两个 EmptyState。
- Execution 行六个标签与 Enabled/Disabled 值。
- `humanizeGoDuration` 单位词改为 `durationHours/Minutes/Seconds` 插值键，签名由 `zh: boolean` 改为接收 `t`。
- 组件标签（Agent Loop/Planner/Synthesizer/Evaluator/Session Relay）：模块级 `COMPONENT_LABELS` 删除，改为组件内 `t()` 映射；各语言值保持英文技术名（与原展示一致）。
- provider 选项：模块级常量删除，选项在组件内构建；`Custom` 收编为 `providerCustom`。
- `zh` / `locale` 局部变量全部移除。

## 刻意保留的字面量（剩余扫描结论）

- 品牌/技术名：`DeepSeek`、`OpenAI`、`Qwen`、`MiniMax`、`GLM`、`SiliconFlow`、`OpenAI-compatible`、`BAAI/bge-m3`、`deepseek-chat`、`API Key`、`Base URL`（后两者部分语言同为英文）。
- 默认配置值：`https://api.deepseek.com`、`https://api.siliconflow.com/v1`、`90s`、`runtime`（`config_source` 回退）、`-`（空时长占位）。
- provider/route/flag key 等数据值、CSS 类、ARIA 角色、query key、mutation 分区标识。
- 扫描命令：`grep "zh ?"` 无命中；`(label|title|placeholder|description|badge|hint|count)="` 无命中。

## 键集

- `tack.llm` 由 22 键增至 **76 键**；脚本断言六个语言文件键集完全一致、值均非空 ✅。

## 测试

- 测试 i18n mock 重构为完整 76 键英文映射并支持 `{var}` 插值（与 `@/lib/i18n` 的 `t(key, vars)` 对齐）；mock 地图在 `useI18n()` 调用时构建，避免 vi.mock factory 提前引用 `ADMIN_MESSAGE` 的 TDZ 风险。
- 新增轻量断言：flag 保存成功 toast 为插值结果 `'Flag trace_enabled updated'`。
- 既有 20 个用例全部保留并通过，无覆盖删减。

## 检查结果

- `git diff --check` ✅
- `npm run test -- src/__tests__/tack/llm-page-permissions.test.tsx` ✅ 20/20
- `npm run test -- src/__tests__/tack` ✅ 55/55（7 个文件）
- `npm run typecheck` ✅
- `npm run lint -- --file page.tsx --file llm-page-permissions.test.tsx` ✅ 无警告无错误
- 六语言键集脚本 ✅（76 键，全等且非空）

T6-C 全部完成，无遗留项。
