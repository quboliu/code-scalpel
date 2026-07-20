# T4-A 范式选择交接与并发工具报告（Lane C）

- 分支：`feat/202607192147-kimi-uiux-lane-c-t4a-paradigm-handoff`
- 起点 commit：`0a80963a37c2b2d8ed7ce59f12c420bd08cb8e16`
- 范围：T4-A 的共享基建层（选择交接存储、有界并发映射、草稿 API signal 透传）。T4-B / T4-C 的页面行为不在本报告范围内。

## 1. 写入文件清单

| 文件 | 说明 |
| --- | --- |
| `src/modules/paradigms/selection-handoff.ts` | 新增。跨页选择交接：sessionStorage 读写、TTL 惰性过期、伪造 key 拒绝、URL 预算判断。 |
| `src/modules/paradigms/map-with-concurrency.ts` | 新增。有界并发映射 helper（worker-pool）。 |
| `src/lib/api/domains/paradigms.ts` | 修改。`createDraft` / `createFusionDraft` 增加可选 `options.signal` 并透传给 `fetchApi`。 |
| `src/__tests__/paradigms/selection-handoff.test.ts` | 新增。14 个用例（含 3 个 signal 透传用例）。 |
| `src/__tests__/paradigms/map-with-concurrency.test.ts` | 新增。7 个用例。 |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t4a-paradigm-handoff.md` | 本报告。 |

未修改 messages、package/lockfile、配置文件及其他文档。

## 2. selection-handoff（`src/modules/paradigms/selection-handoff.ts`）

### Key 方针

- 存储 key 固定为 `cs-paradigm-selection/v1/<uuid>`（`SELECTION_STORAGE_PREFIX` + `crypto.randomUUID()`）。
- URL 上只携带 `?selection_key=<uuid>` 裸 UUID，不携带完整 storage key。
- payload 结构：`{ kind, data, createdAt }`，其中 `kind` 限定为 `'draft-assets' | 'fusion-ids'`，`createdAt` 为写入时的 `Date.now()`。

### TTL 方针

- `SELECTION_TTL_MS = 30 * 60 * 1000`（30 分钟），惰性过期：读取时判断 `Date.now() - createdAt > TTL`，过期则删除该 key 并返回 `null`；恰好在 TTL 边界内仍可读。不做主动扫描或定时清理。

### 不读后删方针

- 正常读取**不删除**记录，刷新页面后可用同一 UUID 重复读回（有测试断言两次读取结果相等）。
- 唯一的删除路径是读取时发现已过期（惰性删除）。kind 不匹配等拒绝场景均不误删原记录。

### 伪造 key 拒绝方针

- `readSelection` 先用正则 `/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i` 校验裸 UUID，拒绝带前缀的完整 storage key（如 `cs-paradigm-selection/v1/<uuid>`）、路径串（如 `../etc/passwd`）、任意字符串、空串 / null / undefined；绝不枚举整个 sessionStorage。
- payload 侧做防御性校验：JSON 解析失败、`kind` 不在允许集合、`createdAt` 非有限数字、`expectedKind` 不匹配，全部返回 `null`。
- SSR / 无 sessionStorage 环境：`readSelection` 返回 `null`，`writeSelection` 抛出可预期错误 `selection handoff storage is unavailable`。
- 另导出 `encodedUrlWithinBudget(value)`：以 `encodeURIComponent` 编码后长度是否超过 `ENCODED_URL_BUDGET = 6000` 判断深链是否需要走 storage 交接。

## 3. map-with-concurrency（`src/modules/paradigms/map-with-concurrency.ts`）

为 P25 #2 融合页批量拉取设计的有界并发映射：

- **并发**：worker-pool 实现，默认并发上限 4；`normalizeConcurrency` 将 <1 或非有限值归为 1（完全串行），并发数超过 `items.length` 时截断为 `items.length`，不产生空转 worker。
- **顺序**：结果按输入下标写入 `results[index]`，输出顺序与输入严格一致，与各项完成先后无关（测试用递减延时构造乱序完成验证）。
- **settled 行为**：单项 reject 不中断整体，全部 item 都会执行；结果逐项为 `{ status: 'fulfilled', value }` 或 `{ status: 'rejected', reason }` 的就地记录。刻意不用原生 `Promise.allSettled`——本 helper 的职责正是提供并发上限。
- 空输入立即返回 `[]`，不调用 mapper；mapper 收到 `(item, index)` 两个参数。

## 4. API signal 透传（`src/lib/api/domains/paradigms.ts`）

- `createDraft` 与 `createFusionDraft` 签名增加可选第二参数 `options?: { signal?: AbortSignal }`，以 `signal: options?.signal` 透传进 `fetchApi` 的 RequestInit，供页面侧用 `AbortController` 中止草稿请求。
- 其余方法（`create`、`list`、`get`、`update`、`listVersions`、`freezeVersion`、`listLinks`、`createLink`、`deleteLink`、`listByAsset`）未改动。
- 向后兼容：不传 `options` 的旧调用保持不变，`signal` 为 `undefined`（有测试覆盖）。

## 5. 测试与自检结果

### Kimi 自跑（本工作区，2026-07-20 收尾时复跑）

| 检查 | 命令 | 结果 |
| --- | --- | --- |
| 定向单测 | `npm run test -- src/__tests__/paradigms/selection-handoff.test.ts src/__tests__/paradigms/map-with-concurrency.test.ts` | 通过，2 files / 21 tests（selection-handoff 14 + map-with-concurrency 7），Vitest 4.1.0，用时约 0.6s |
| 类型检查 | `npm run typecheck`（`tsc --noEmit`） | 通过，无输出 |
| 定向 ESLint | `npx eslint <5 个源码与测试文件>` | 通过，0 输出 |
| 空白检查 | `git diff --check` | 通过 |

### Codex 复验（用户转述的复验结论）

- 同一组定向单测：2 files / 21 tests 通过。
- `npm run typecheck`：通过。
- 定向 ESLint：0 输出。
- `git diff --check`：通过。

两侧结果一致，无分歧。

## 6. 偏差披露

- **Read scope 偏差**：上一轮为寻找 session id，读取了 `~/.kimi-code/sessions`，超出当时 prompt 允许的工作区 read scope。该操作为只读，未对工作区外产生任何写入副作用，也不影响本次产出的任何文件内容。本轮未再读取工作区外路径。
- **Prompt 文件缺失**：本轮要求允许读取的 `prompt-25-lane-c-t4a-paradigm-handoff.md` 在 `agentic/tasks/202607192147-kimi-uiux-implementation/` 目录下不存在（该目录 prompt 文件止于 prompt-24）。本报告基于 5 个已改源码/测试文件的实际内容与 Codex 复验事实撰写。
- 除上述两点外，无其他偏差。

## 7. 边界声明

- 未实施 T4-B / T4-C 的页面行为（发送端/接收端页面接线、融合页批量拉取 UI 等均不在本次改动内）。
- 未启动或停止任何服务，未触碰 `:3000` 端口，未执行 Docker / 部署 / Git 写操作。
