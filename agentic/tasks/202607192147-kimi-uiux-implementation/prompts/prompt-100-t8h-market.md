# T8-H / P17：Market 页面全量 UI/UX 精修

模型/任务：K3 自主完成本批 Market 页面升级；停在 T8-H，不开始 T8-I。以现有功能为基准，只升级，不可删除任何既有资产类型、查询、QuickLook、Fork 或 full-page 导航能力。

## 已冻结的范围与事实

- 路由：`/market`，页面是客户端页，已有 `Suspense`。
- P17 本批必须完整实现：
  1. 页头工具带化并消费现有 `SearchInput`；
  2. `?q`、`?page`、`?sort`（并保持既有 `?type`）的读/写/恢复/无效值清理深链；
  3. browse 模式的**部分失败**独立胶囊行、逐项重试，不能因一种资产类型失败而清空成功分区；
  4. 移动端「加载更多」累积加载、`aria-live` 数量公告，桌面分页保留语义且 URL 同步；
  5. Fork 闭环：Market runtime 的 `fork` 契约向后兼容地放宽为 `Promise<{ id: string } | void>`，diagram/doc runtime 返回 API 真正的新 id；`handleFork` 成功 toast 后提供「查看」并能导航至 fork 后资产，失败保留弹窗/可重试；
  6. QuickLook 的主操作、键盘/焦点/加载/错误态与 full-page fallback 都清楚可用；
  7. 筛选模式状态有明确可访问提示，筛选清除路径完整。
- 已有 `runtime-types.ts` 中 `fork?: (asset) => Promise<void>`，diagram/doc wrapper 都只 await API；这是本批最高风险，必须从真实 API 返回结构导出 id，若 API 类型不保证 id，要运行时安全守卫，绝不可捏造字段。
- `useMarketAssets` 当前仅从 URL 读 `type`，browse 使用 `Promise.all`（任一失败清空全部），分页是替换页。
- `MarketQuickLook` 已有 Dialog、fork 与 full-page 链接；现有产品能力必须保留。

## 允许读的源码范围

仅为完成上述工作可读：

- `src/app/(dashboard)/market/**`
- `src/components/market/MarketQuickLook.tsx`
- `src/components/hf/SearchInput.tsx`、`AssetGrid.tsx`、`EmptyState.tsx`、`ErrorState.tsx`、`CardSkeleton.tsx`
- `src/components/ui/**`（只读复用）
- `src/platform/modules/runtime-types.ts`、`runtime-registry.ts`
- `src/modules/{diagram-sets,doc-collections}/runtime.ts`
- 对应 API domain/types/OpenAPI、i18n 文件、已有 Market/QuickLook 测试及相邻页面 URL 测试惯例。

## 唯一可写范围

- `src/app/(dashboard)/market/page.tsx`
- `src/app/(dashboard)/market/_components/use-market-assets.ts`
- `src/app/(dashboard)/market/_components/market-pagination.tsx`
- 可新建或修改该目录内仅为 P17 所需的私有组件
- `src/components/market/MarketQuickLook.tsx`
- `src/platform/modules/runtime-types.ts`
- `src/modules/diagram-sets/runtime.ts`
- `src/modules/doc-collections/runtime.ts`
- `messages/en.json`、`messages/zh.json`、`messages/zh-TW.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`（只新增/调整本批 `market.*` key，六语严格同构）
- `src/__tests__/market/market-page-uiux.test.tsx`（可新建）
- `src/__tests__/components/market-quicklook-actions.test.tsx`（只为契约变更必要时修改）
- 本 prompt、`agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8h-market-implementation.md`

禁止改 API 后端、全局 CSS、模块注册/manifest、其它页面/组件、认证、Docker/服务配置、`main`。不可用临时 mock 替代真实产品契约。

## 非协商实现要求

1. 优先复用 `SearchInput`，不要再手写 input；工具带的响应式顺序应是搜索 → 类型 → filters/sort，窄屏仍可完整操作。
2. 所有 URL 写入都用 `router.replace(..., { scroll: false })`；保留无关 query；返回无筛选时清掉不必要参数；每个无效 `page/sort/type` 都有确定、幂等的回退，而非只在内存中修正。
3. `q` 仍 300ms 防抖，但 URL 只写稳定值；搜索、type、engine、tag、sort 改动重置 page；不可造成无限 replace 或请求竞态回写。
4. browse 部分失败使用 `Promise.allSettled` 或同等根本解，显示成功分区、失败 type 胶囊与各自 retry；全失败才走全页错误。无效分区不应被伪装成空数据。
5. 窄屏累积加载不可打乱既有 API 页码/总数口径、重复键或返回顶部；按钮 aria-label 必须包含剩余/目标信息，live region 报告本次可见量/总数。桌面 Pagination 保持可键盘操作。
6. Fork 成功的新资产可直接查看：若返回 id，计算 runtime fullPageHref 后给本地化 toast action；返回 void 保持成功 toast，不假装有 id；不应在 fork 成功时悄然关闭/丢失恢复路径。先确认每个 API 返回类型再改 wrapper。
7. Dialog 必须保持原有 focus trap/ESC；主操作在无 fork 权限时给出可理解的替代行为（打开完整页），pending 防重复，错误不吞。
8. loading、empty、partial-error、all-error、零结果、长标题、键盘、focus、ARIA、reduced motion（若新增动画）均需完成。
9. 文案全部 i18n。不要用 locale === 'zh' 直接新增可见文字。六语 key 集机械自检。

## 测试与报告

- 新/扩测试至少覆盖：URL `q/page/sort/type` restore/写入/清理、部分失败并各自 retry、桌面页码与窄屏累积加载、live region、QuickLook fork `{id}` 与 `void` 两种成功路径/失败重试、标题或无 fork 权限 fallback、筛选提示和 a11y 主路径。
- 可以静态阅读与编辑，但**不可**执行 shell、Git、npm、测试、build、lint、浏览器、网络、服务、Docker、端口或子代理。若你违反，只能如实写报告，不能掩盖。
- 报告用华文：逐项映射、文件级变更、真实 API/类型证据、明确的风险/回滚、测试覆盖（未运行必须直说）、写域自检和 K3 过程边界声明。
- 完成后停止。不要 commit/push，不开始下一批。
