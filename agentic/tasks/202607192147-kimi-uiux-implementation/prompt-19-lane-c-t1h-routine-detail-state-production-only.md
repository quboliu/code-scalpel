# Kimi K3 执行包：Lane C / T1-H 例程详情操作与分区陈旧态（production-only）

你是 Kimi Code K3，由 Codex 主导、监督和最终验收。本包是一个窄、可回滚的生产实现微批。严格在新 Lane 分支工作，绝不触碰 `main`、线上容器或 `:3000`。

## 0. 不可越过的护栏

开始时先执行并在报告里记录：

```bash
pwd
git branch --show-current
git rev-parse HEAD
git status --short
```

预期：

- cwd：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- branch：`feat/202607192147-kimi-uiux-lane-c-t1h-routine-detail-state`
- start HEAD：`d15349ffaadaee4f1a79f0a5ee797b56ddac45f4`
- 开始时 tracked worktree 必须干净；本 worktree 已有独立且被 ignore 的 `node_modules/`，不得删除、重装或 stage。

若任一护栏不符，立即停止，只报告，不修文件。

禁止：

- 不得 commit / push / merge / rebase / stash / 改 Git 配置。
- 不得启停容器、服务或任何端口，不得部署。
- 不得读取或修改后端、设计参照、实验室或归档目录。
- 不得改 messages、测试、API/types、package/lockfile、共享组件或任何非白名单生产文件。
- 不得运行 build、全量 test、`npm ci`或并行验证。
- 不得使用 `pkill -f` / `pgrep -f`。

## 1. 先读证据，再改代码

必须定向读取：

1. 冻结评审文档 P40 的“页面使命”、“UX 问题”、实施表 #1/#2 及验收标准 #1—#3：
   `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`
2. 目标页：
   `src/app/(dashboard)/tasks/routines/[id]/page.tsx`
3. 只读依赖：
   - `src/app/(dashboard)/tasks/routines/_components/use-routines.tsx`
   - `src/components/tasks/task-data-health-notice.tsx`
   - `src/components/hf/ErrorState.tsx`
   - `src/components/hf/PageHeader.tsx`
   - `src/lib/api/domains/routines.ts`
   - `messages/en.json` 与 `messages/zh.json` 的 `tasks.routines` / `tasks.dataHealth` 现有 key（只读）

先在报告里列出你确认的两个 query key、两个轮询周期、两个 mutation API 参数与现有可复用 i18n key。

## 2. 唯一生产白名单

只允许修改：

- `src/app/(dashboard)/tasks/routines/[id]/page.tsx`

只允许新建报告：

- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t1h-routine-detail-state.md`

其他任何路径变更都是越界，必须停止。

## 3. 精确实现范围

### A. 详情页页头操作

在现有 `PageHeader.action` 接入两个动作，仅在 `routine` 存在时显示：

1. 手动触发：`api.routines.trigger(id)`。
   - 按钮 pending 期禁用/显示 loading，不影响启停按钮的独立 pending。
   - 成功：invalidate `['routine-runs', id]` 与 `['routine', id]`，再用现有 `tasks.routines.triggerSuccess` 成功 toast。
   - 失败：非空 `Error.message` 优先，否则用现有 `tasks.routines.triggerFailed` 错误 toast。
2. 启停：`api.routines.update(id, { state })`。
   - 现状 `enabled` 则目标 `paused`；现状 `paused`/`completed` 则目标 `enabled`。
   - 按钮文案复用现有 `tasks.routines.action.pause` / `tasks.routines.action.enable`。
   - 成功：invalidate `['routine', id]`。
   - 失败：非空 `Error.message` 优先，否则用现有 `tasks.routines.stateUpdateFailed` 错误 toast。

复用现有 Button、lucide icon、Sonner toast 与 React Query；不创建第二套基础件。

### B. 两查询分区 retry + 陈旧态

两个 query 必须保持独立：

- routine：`['routine', id]`，`refetchInterval: 15000`
- runs：`['routine-runs', id]`，`refetchInterval: 10000`

要求：

1. 各自暴露 `refetch`、`isFetching`、`dataUpdatedAt`，不得引入 `placeholderData`、`initialData`、跨 id 缓存占位或合并 query。
2. 初次失败（无对应 data）：对应分区显示完整错误态 + retry；retry 只调用该 query 的 `refetch`，按钮 pending 只跟该 query `isFetching`。可复用 `ErrorState` 或现有 `EmptyState.action`，但必须有真实可达 retry。
3. 背景刷新失败（对应 data 仍存在）：继续渲染最后成功的 routine 信息/运行历史，不得替换成整区错误；在对应分区显示 `TaskDataHealthNotice variant="stale"`，文案复用 `tasks.dataHealth.refreshFailedAt`，时间取该 query 的 `dataUpdatedAt`。
4. 恢复成功后 `error` 清空，陈旧条必须自动消失。
5. test id 固定为：
   - routine 陈旧条：`routine-detail-data-stale`
   - runs 陈旧条：`routine-runs-data-stale`

### C. 严格不做

- 不改 InfoCard/AssetCard 结构、prompt 高度、RunRow 时长、trace link、50 条上限文案、移动端布局。
- 不改现有返回链接、绘制、格式化或业务字段。
- 不新增 i18n key；不写内联中英文分支。
- 不更改 API 参数/响应、query key、轮询周期、全局 React Query 配置。

## 4. 报告

产出 `lane-c-t1h-routine-detail-state.md`，必须包含：

- 护栏结果与开始 HEAD。
- 查询/mutation 契约表。
- 逐项列出页头动作、初次错误、缓存陈旧、恢复消条的实现。
- 明确证明 15s/10s、query key、无 placeholderData 和白名单未漂移。
- 验证结果、warning 是否新增。
- 报告写完后最后再执行一次 `git status --short`，把最终结果原样放入报告；不得在该步骤之后再改任何文件。

## 5. 只允许的串行自检

实现完成后严格串行（不得并行）：

```bash
git diff --check
npm run typecheck
./node_modules/.bin/eslint 'src/app/(dashboard)/tasks/routines/[id]/page.tsx'
git status --short
```

不要运行 Vitest/build；Codex 会补测试并做完整门禁。
