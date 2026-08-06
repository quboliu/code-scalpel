# Kimi K3 主导执行包：T4-A Paradigm selection handoff 与有界并发 helper

Model/task: 使用 `kimi-code/k3` 主导实现 T4-A。Codex 只做边界控制、审计与最终验收；本轮请你直接落盘实现、测试与报告，不要只输出设计。

工作目录：
`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`

分支与起点：
- 当前必须位于 `feat/202607192147-kimi-uiux-lane-c-t4a-paradigm-handoff`
- 起点必须是 `0a80963a37c2b2d8ed7ce59f12c420bd08cb8e16`
- 写入前先只读确认 `git status --short` 清洁。

允许读取：
- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 中 T4-A/T4-B/T4-C 相关段落。
- `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md` 中 P24/P25/T4 相关段落。
- `src/lib/api/domains/paradigms.ts`
- `src/lib/api/_client.ts`
- `src/lib/api/types/paradigms.ts`
- 既有测试风格：`src/__tests__/lib/api.test.ts`、`src/__tests__/paradigms/**`、`src/lib/api/domains/*.test.ts` 中与 vitest/fetch/sessionStorage/mock 时间相关的最小必要文件。

允许写入（严格白名单）：
- 新建 `src/modules/paradigms/selection-handoff.ts`
- 新建 `src/modules/paradigms/map-with-concurrency.ts`
- 修改 `src/lib/api/domains/paradigms.ts`
- 新建 `src/__tests__/paradigms/selection-handoff.test.ts`
- 新建 `src/__tests__/paradigms/map-with-concurrency.test.ts`
- 新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4a-paradigm-handoff.md`

禁止：
- 不得写任何白名单外文件。
- 不得修改页面、组件、messages、globals、package/lockfile、OpenAPI 生成文件、后端请求文档。
- 不得启动/停止服务，不得触碰 `:3000`，不得 Docker/部署/Git 写操作。
- 不得实施 T4-B/T4-C 页面行为：不要改 draft/fusion page、发送端、Canvas、from 参数、取消按钮、骨架 UI。
- 不得新增依赖。
- 不得使用 `--auto`、`--yolo`、`--plan`。

实现目标 1：`selection-handoff.ts`
- 导出：
  - `ENCODED_URL_BUDGET = 6000`
  - `SELECTION_TTL_MS = 30 * 60 * 1000`
  - `SELECTION_STORAGE_PREFIX = 'cs-paradigm-selection/v1/'`
  - `type SelectionHandoffKind = 'draft-assets' | 'fusion-ids'`
  - `type SelectionHandoffPayload<T = unknown> = { kind: SelectionHandoffKind; data: T; createdAt: number }`
  - `writeSelection<T>(kind: SelectionHandoffKind, data: T): string`
  - `readSelection<T = unknown>(selectionKey: string | null | undefined, expectedKind?: SelectionHandoffKind): SelectionHandoffPayload<T> | null`
  - `encodedUrlWithinBudget(value: string): boolean`
- `writeSelection` 使用 `crypto.randomUUID()` 生成 UUID；storage key 是 `${SELECTION_STORAGE_PREFIX}${uuid}`；返回值为 UUID，供 URL `?selection_key=<uuid>` 使用。
- `readSelection` 只接受 UUID；拒绝带前缀的完整 storage key、路径、任意字符串、空值；禁止枚举整个 sessionStorage。
- `readSelection` 根据 UUID 拼出完整 storage key 读取；JSON 解析失败、kind 不合法、createdAt 非数字、过期、expectedKind 不匹配都返回 null。
- TTL 过期要惰性删除该 key；正常读取不得删除，刷新可恢复。
- SSR/无 sessionStorage 环境要安全返回 null 或抛出可预期错误：建议 `writeSelection` 在无 sessionStorage 时抛 `Error('selection handoff storage is unavailable')`，`readSelection` 返回 null。
- 不要截断 payload，不做压缩，不做后端请求。

实现目标 2：`map-with-concurrency.ts`
- 导出：
  - `type MapWithConcurrencyResult<T> = { status: 'fulfilled'; value: T } | { status: 'rejected'; reason: unknown }`
  - `mapWithConcurrency<TInput, TOutput>(items: readonly TInput[], mapper: (item: TInput, index: number) => Promise<TOutput> | TOutput, concurrency?: number): Promise<Array<MapWithConcurrencyResult<TOutput>>>`
- 默认并发为 4。
- 保持输出顺序与输入一致。
- 单项 reject 不得中断整体；返回 rejected 项。
- 空数组立即返回空数组。
- 并发小于 1、非有限数字时按 1 处理；大于 items.length 时自然不超过 items.length。
- 不使用原生 `Promise.allSettled` 代替 worker-pool；本任务要求有并发上限。

实现目标 3：`src/lib/api/domains/paradigms.ts`
- `createDraft(data, options?: { signal?: AbortSignal })`
- `createFusionDraft(data, options?: { signal?: AbortSignal })`
- 只透传 `signal` 到 `fetchApi` 的 `RequestInit`，保持 method/body/endpoint/返回类型不变。
- 向后兼容现有调用；不改其他 API。

测试要求：
- `selection-handoff.test.ts` 至少覆盖：
  - `writeSelection` 写入后 `readSelection` 能按 UUID 读回，且不会读后删除；
  - storage key 使用 `cs-paradigm-selection/v1/<uuid>`；
  - `encodedUrlWithinBudget` 对 6000 内/超出返回正确；
  - 过期记录惰性删除；
  - 伪造 key、完整 storage key、错误 kind、坏 JSON 都返回 null；
  - 无 sessionStorage 时 read 返回 null，write 抛可预期错误。
- `map-with-concurrency.test.ts` 至少覆盖：
  - 并发上限默认 4；
  - 输出顺序保持；
  - fulfilled/rejected mixed 结果不短路；
  - 空数组；
  - concurrency 小于 1 时按 1 串行。
- API signal 透传可以在 `selection-handoff.test.ts` 之外新增第三个测试文件不允许；请放在其中一个白名单测试文件内，mock `fetch` 验证 `createDraft` 和 `createFusionDraft` 的 `RequestInit.signal` 被传入，且旧调用仍不要求 options。

验收命令（串行执行）：
- `npm run test -- src/__tests__/paradigms/selection-handoff.test.ts src/__tests__/paradigms/map-with-concurrency.test.ts`
- `npm run typecheck`
- `npx eslint src/modules/paradigms/selection-handoff.ts src/modules/paradigms/map-with-concurrency.ts src/lib/api/domains/paradigms.ts src/__tests__/paradigms/selection-handoff.test.ts src/__tests__/paradigms/map-with-concurrency.test.ts`
- `git diff --check`

报告要求：
写 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4a-paradigm-handoff.md`，华文，包含：
- 写入文件清单；
- selection-handoff 的 key/TTL/不读后删/伪造 key 拒绝策略；
- map-with-concurrency 的并发、顺序、settled 行为；
- API signal 透传说明；
- 测试与自检结果；
- 明确声明未实施 T4-B/T4-C 页面行为、未触碰服务/端口/部署。

完成前自检：
- `git status --short` 只允许白名单文件。
- `rg -n "TODO|TBD|PLACEHOLDER|略|后续再说" <新增/修改文件>` 不得命中未解决占位。
- 终端最终输出 session id、写入文件、测试结果、是否有任何偏离。
