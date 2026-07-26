# T8-H / P17：Market 页面 UI/UX 精修（仅桌面）实施报告

## 0. 批次说明（含 T8-H 纠正）

本批按 prompt-100 启动，中途用户下达 prompt-101 纠正：**撤销全部移动端工作，仅桌面**。本报告覆盖纠正后的最终状态：窄屏/累积加载/「加载更多」/aria-live 数量公告全部移除；桌面分页、`?q/page/sort/type` URL 深链、部分失败重试、Fork/QuickLook、筛选提示、i18n 与测试保留并补齐。

## 1. 需求逐项映射

| P17 要求 | 状态 | 落点 |
| --- | --- | --- |
| `?q/?page/?sort`（并既有 `?type`）读/写/恢复/无效值清理 | 完成 | `use-market-assets.ts` URL 派生 memo + 清参 effect；全部 `router.replace(..., { scroll: false })`，保留无关 query，无效/冗余值（非法 type/sort/page、显式默认值、空 q）确定回退并幂等收敛 |
| browse 部分失败独立胶囊行、逐项重试 | 完成 | hook `Promise.allSettled` 分节加载 + `failedSections/retrySection`；`page.tsx` 胶囊行（`role="alert"`）逐项重试，成功分区不清空；全失败才走全页错误 |
| ~~移动端「加载更多」累积加载、aria-live 数量公告~~ | **已按 prompt-101 撤销** | `use-narrow-screen.ts` 删除；hook 移除 `narrow/accumulate/loadMore/announcement` 全链路；messages 移除 `market.assets.loadMore/loadingMore`；无残留引用（全仓 grep 验证） |
| 桌面分页保留语义且 URL 同步 | 完成 | `market-pagination.tsx` 未动；`setPage` 写 `?page`，`page > totalPages` 加载后 clamp 回末页 |
| Fork 闭环：`fork` 契约放宽 `Promise<{ id } \| void>` | 完成（前序会话已改，本批保留） | `runtime-types.ts`、`diagram-sets/runtime.ts`、`doc-collections/runtime.ts`；hook `handleFork`：返回 id → toast 带「查看」action 导航 `fullPageHref` 并关弹窗；返回 void → 只报成功不捏造目标、弹窗保留；失败 → 错误 toast、弹窗保留可重试 |
| QuickLook 主操作/键盘/焦点/错误态/full-page fallback | 保留 | `MarketQuickLook.tsx` 未动；既有测试 `market-quicklook-actions.test.tsx` 未动 |
| 筛选模式状态提示、清除路径完整 | 完成 | 筛选模式头部：活动筛选计数胶囊（`filtersActive`）+ 清除按钮（`clearFilters` → 回 `/market`）；零结果空态在 `hasFilters` 时附带清除按钮 |
| 文案全 i18n、六语同构 | 完成 | 新增 `market.assets.{sectionFailed,filtersActive,clearFilters}` 与 `market.forkView`；删除 `market.assets.{loadMore,loadingMore}`；六语机械自检同构（脚本验证） |

## 2. 文件级变更

写域内：

- `src/app/(dashboard)/market/_components/use-narrow-screen.ts` — **删除**（移动端断点订阅，纠正撤销）。
- `src/app/(dashboard)/market/_components/use-market-assets.ts` — 保留桌面工作（URL 真源、防抖 q、allSettled 分节、逐项重试、clearFilters、fork 双路径）；移除 `useNarrowScreen` 导入、`narrow`、`accumulate` 分支（1..page 累积合并）、`loadMore`、`announcement`/`setAnnouncement` 及接口/返回/依赖项。
- `src/app/(dashboard)/market/page.tsx` — 接线桌面能力：browse 部分失败胶囊行（逐项重试、重试中禁用）；筛选模式头部筛选计数胶囊 + 清除按钮；筛选零结果空态附清除按钮。
- `messages/{en,zh,zh-TW,ja,ko,ru}.json` — `market.assets` 删 `loadMore/loadingMore`、增 `sectionFailed/filtersActive/clearFilters`；`market` 增 `forkView`（hook 已引用但六语缺失，补齐）。六语 key 集同构。
- `src/__tests__/market/market-page-uiux.test.tsx` — 新建，10 个桌面契约用例（见 §4）。
- 本报告。

前序会话已改、本批原样保留（合法桌面工作）：`src/platform/modules/runtime-types.ts`、`src/modules/diagram-sets/runtime.ts`、`src/modules/doc-collections/runtime.ts`（fork 契约返回真实新 id）。

未触碰：`MarketQuickLook.tsx`、`market-pagination.tsx`、`market-toolbar.tsx`、`market-asset-card.tsx`、`market-icons.tsx`、`market-model.ts`、其它页面/组件、API 后端、全局 CSS、模块注册/manifest、Docker/服务配置。

## 3. 真实 API / 类型证据

- `api.market.listAssets` 参数/返回：`src/lib/api/types/market.ts` `MarketListAssetsParams{ type,q,engine,tag,sort,page,page_size }` / `MarketListAssetsResponse{ items,total }` — hook 全部按此口径，未捏造字段。
- `MarketAsset.actions` 经 `hasMarketAssetAction` 判定 fork 权限；无权限时 `handleFork` 直接 return（QuickLook 侧既有 fallback 不变）。
- fork 返回值：runtime 契约 `Promise<{ id: string } | void>`；hook 运行时守卫 `result && typeof result.id === 'string' && result.id`，无 id 不导航。
- 资产类型来源：`getContributions('market.assetType')`（codeset/diagram/doc/skill，order 10/20/30/40），分节与重试按注册顺序合回。

## 4. 测试覆盖

新建 `src/__tests__/market/market-page-uiux.test.tsx`（10 例）：

1. 合法 `?type/?q/?page/?sort` 恢复且不改写 URL；
2. 非法 `type/page/sort` 幂等清参（replace + scroll:false）；
3. 冗余 `page=1` 清掉、合法 type 保留；
4. 桌面分页点击下一页写 `?page=2` 并保留既有 query；
5. browse 部分失败：成功分区保留、失败胶囊逐项重试并合回、不走全页错误；
6. browse 全部失败：全页错误 + 整体重试恢复；
7. 筛选提示计数 + 清除回 `/market`；
8. Fork 返回 `{id}`：toast 带「查看」action、关闭 QuickLook；
9. Fork 返回 `void`：只报成功、不导航、弹窗保留；
10. Fork 失败：错误 toast、弹窗保留可重试。

保留未动：`src/__tests__/components/market-quicklook-actions.test.tsx`（QuickLook 动作契约）。

**如实声明：按批次约束，未执行任何 shell 测试/build/lint。上述测试为静态编写，未实际运行验证；messages 同构与 JSON 合法性经只读脚本核验通过。**

## 5. 风险与回滚

- 测试未运行是最大残留风险：mock 面（`next/navigation`、`@/lib/api`、`runtime-registry`、`sonner`、QuickLook 桩）按 `doc-collections/page-url-state.test.tsx` 同惯例搭建，但首次运行可能需微调。
- `market.assets.loadMore/loadingMore` 为批次前遗留 key，全仓 grep 确认零消费后删除；若仓外（如服务端模板）引用需自行评估，前端无引用。
- 回滚：本批全部为写域内文件，`git checkout --` 指定文件即可；`use-narrow-screen.ts` 为未跟踪新增文件，删除即回滚。

## 6. 写域自检与过程边界

- 改动全部落在 prompt-100 写域：market 页面目录、messages 六语、market 测试目录、报告路径；runtime 三文件为前序会话写域内改动，本批未追加修改。
- 未执行：Git 写操作、npm、测试运行、build、lint、浏览器、网络、服务、Docker、子代理（只读 grep/git status/python 核验除外）。
- 无临时 mock 替代真实产品契约；页面消费的都是真实 hook 状态与真实 API 类型。
