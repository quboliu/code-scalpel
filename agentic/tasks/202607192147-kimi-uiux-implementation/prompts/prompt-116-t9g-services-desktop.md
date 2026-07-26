# T9-G / P41 — Services 监控页精修（仅桌面）

你是本任务的 UI/UX 与实现主导。请在当前隔离 worktree 完整自主完成 T9-G；不需要等待 Codex 中途答复。完成后留下实施报告，停在 worktree，不要自行 Git commit/push/merge/rebase，不要部署、起停服务或触碰 `:3000`，不要使用 subagent。

## 任务边界

- 当前 branch：`feat/202607192147-kimi-uiux-lane-g-t9g-services-r2`，基线为正式功能分支 `311e47c`。
- 绝不切换或写入 `main`、其它 worktree、后端、Docker、全局配置。
- 仅允许修改：
  - `src/app/(dashboard)/tasks/services/page.tsx`
  - `src/lib/api/types/observability.ts`
  - `src/__tests__/tasks/services-states.test.tsx`
  - `src/__tests__/tasks/services-i18n.test.tsx`（如现有测试实际需要扩展）
  - 该页面直接需要的六语 `messages/{zh,zh-TW,en,ja,ko,ru}.json`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9g-services-implementation.md`
  - 本 prompt（如须记录事实）
- 不改 API client、路由、共享组件、全局 CSS、其它任务页面；不可凭空新增后端请求或端点。

## 硬约束

1. 用户明确 **不做移动端**。不得新增或修改 `sm:`、`md:`、`lg:`、`xl:`、`2xl:`、`max-*:` breakpoint class，不做窄屏重排/抽屉/移动专用交互；既有断点不要顺手重写。
2. 保持已有明亮、紧凑监控语言；不做视觉重置、不加依赖、不用 timeout/skip/silence 掩盖问题。
3. 所有新增可见文本走 i18n；六语 key 集合必须完全相同、均非空。新增 `aria-label` 同样本地化。
4. 监控 UI 必须诚实：不能虚构 canonical URL、链接、PromQL 或服务状态；失败/无缓存/陈旧数据的既有语义不可退化。

## P41 #2—#7

以 `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` §2.9 T9-G 为准。

### #2 状态排序

- 服务卡必须稳定排序：`down` 最前、`degraded` 其次、其后 `unknown`、最后 `up`；同状态维持原始服务端顺序，不能按名称重排破坏稳定性。
- 只改变服务呈现顺序，不改变原始 API 数据、计数或刷新预算。

### #3 真实 URL 与安全链接

- 在 `ObservabilityServiceStatus` 及必要的现有 observability link 类型中添加可选 canonical `url?: string`（仅手写类型，不能改 OpenAPI 生成文件）。
- 有 `url` 时：仅 `http:` / `https:` scheme 合法才渲染外链，并优先使用它；`javascript:`、`data:`、相对 URL、非法 URL 一律**不渲染可点击链接且不回退**到端口拼接，向用户呈现诚实的不可用说明。
- URL 缺失且有 port 时，才使用现有 `http://<当前 hostname>:<port>` fallback；文案需明确这只是 fallback，不是假装 canonical。URL 缺失且无 port 的内部服务维持非链接说明。
- 不要猜测或构造不存在的 path。所有外链用安全 `target="_blank" rel="noreferrer"`。
- 把「后端应提供 canonical url」作为 B2 留在报告中（不要越权修改后端文档，Codex 集成时处理）。

### #4 PromQL 细节

- metric 有真实 `query` 时，以语义 `<details>`/`<summary>` 暴露为可折叠的 PromQL 查询，不把 query 藏在仅鼠标 hover 的 title；完整 query 可复制、使用等宽显示、长行不破坏布局。
- 无 query 时不显示空 disclosure；metric 当前 unavailable/available 的值语义维持真实。

### #5 状态辨识与内部服务

- 状态点在明亮底色上须有明确且彼此区分的颜色/文字/状态组合，不能只靠颜色；确保 down/degraded/up/unknown 都有可见状态文本与合适对比度。
- 内部服务说明要明确「没有对外入口」的原因，不应与 URL 缺失 fallback 混淆。

### #6 桌面网格与可达性

- 页面现有卡片结构作一致的桌面级层次整理，但禁止新增断点类。
- 每一个外链必须有包含服务/链接名称与目标性质的本地化 `aria-label`；不能仅依靠「打开服务」泛文案。
- 保留键盘焦点可见和现有错误/陈旧提示。

### #7 测试与报告

- 扩展 `services-states.test.tsx`：稳定状态排序、canonical URL 优先、合法 scheme、非法 URL 不渲染且不 fallback、缺 url 的明确 fallback、内部服务、外链可访问名称、PromQL disclosure、陈旧/初始错误不回退。
- 扩展既有 `services-i18n.test.tsx`（或只在确有现有 key 覆盖时）验证六语新增 keys 同构、非空。
- 报告用中文如实写出：逐条映射、数据/安全 URL 决策、i18n/a11y、测试命令及实测结果、B2 后端登记提醒、白名单核对、过程中的失败/越界（如有）。

## 自检（必须实跑）

```bash
git diff --check
npm test -- src/__tests__/tasks/services-states.test.tsx src/__tests__/tasks/services-i18n.test.tsx
npm run typecheck
```

失败请根治再重跑。完成后不要 commit/push；Codex 会独立验收、跑更宽门禁并负责集成。
