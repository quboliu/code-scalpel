# T9-G 审计返修：空 canonical URL 不得回退（K3）

模型/任务：Kimi Code K3。只修正本任务已实现的 `/tasks/services` 链接安全边界；这是一次独立、最小的审计返修，不开展下一项任务。

## 已确认的根因

`src/app/(dashboard)/tasks/services/page.tsx` 的 `resolveServiceLinkTarget(url, port, path?)` 以 `if (url)` 区分 URL 是否下发。因此后端若显式下发 `url: ""`，页面会误判为 URL 缺失并回退到 `host:port`。这违背已定规则：**只要 URL 字段存在但不是有效的绝对 http(s) URL，就必须显示不可用且绝不端口回退**。

## 读写边界

- 可读：仅 `src/app/(dashboard)/tasks/services/page.tsx`、`src/lib/api/types/observability.ts`、`src/__tests__/tasks/services-states.test.tsx`、`src/__tests__/tasks/services-i18n.test.tsx`、`messages/{en,ja,ko,ru,zh-TW,zh}.json` 和本任务报告。
- 可写：**仅** `src/app/(dashboard)/tasks/services/page.tsx`、`src/__tests__/tasks/services-states.test.tsx`、`agentic/tasks/202607192147-kimi-uiux-implementation/reports/t9g-services-implementation.md`。
- 禁止：不得修改其他文件、依赖、消息文案、API 类型、Docker、配置、端口、服务；不得运行/停止服务、部署、commit、push、创建 worktree 或委派 subagent。

## 必须实施

1. URL 的“存在”判定必须基于字段是否为 `undefined`，而不是 truthiness；明确下发的空字符串应进入 invalid 路径。
2. 在 `services-states.test.tsx` 增加回归断言：`url: ''` 且有 `port` 时没有 `<a>`、显示 `observability.linkUnavailable`、且 DOM 不含该端口；不得只改已有测试的集合而不单独覆盖此边界。
3. 保持现有契约：合法 `http/https` canonical URL 优先；缺失 URL（字段为 `undefined`）才允许 fallback；`javascript:`、`data:`、相对 URL、空字符串均不可链接；禁止新增任何响应式断点 class（`sm:`/`md:`/`lg:`/`xl:`/`2xl:`/`max-*:`）。
4. 在既有报告新增一条简短「审计返修」记录，说明根因、修复和新增测试。

## 验证与交付

- 运行 `npm test -- src/__tests__/tasks/services-states.test.tsx src/__tests__/tasks/services-i18n.test.tsx`、`npm run typecheck`、`git diff --check`。
- 运行新增行断点扫描；输出结果。
- 最终只汇报修改文件、测试数与验证结果。停止，不做其他任务。
