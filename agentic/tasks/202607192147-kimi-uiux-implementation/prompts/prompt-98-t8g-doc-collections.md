# T8-G / P15：文档集合列表体验精修

你是本批次主实现者。请在当前 worktree 一次完成 `/doc-collections` 的完整升级、专属测试及华文报告；不需要中途确认。保持既有亮色、紧凑资料库与 token 化设计语言，绝不损失搜索、筛选、预览、详情、圈选与画像卡过滤功能。

## 严格边界

- 禁止终端、Git、npm、测试/构建、浏览器、网络、Docker、服务/端口或子代理；不要声称执行过。
- 仅可编辑：
  - `src/app/(dashboard)/doc-collections/page.tsx`
  - `src/app/(dashboard)/doc-collections/_components/doc-library-row.tsx`
  - `src/app/(dashboard)/doc-collections/_components/doc-preview-rail.tsx`
  - `src/app/(dashboard)/doc-collections/_components/doc-filter-chips.tsx`
  - `src/app/(dashboard)/doc-collections/_components/doc-filter-rail.tsx`
  - `src/app/(dashboard)/doc-collections/_components/doc-toolbar.tsx`
  - `src/app/globals.css`（只迁移本页 `paper-list/pwc-empty/chip-clear/load-more/doc-collection-index-grid` 的定义与调用；确认无其它调用后才删除）
  - `messages/*.json`（新 key 六语完全对齐）
  - `src/__tests__/doc-collections/doc-collections-list-uiux.test.tsx`（新建）
  - 本 prompt、`reports/t8g-doc-collections-implementation.md`
- 不得改 API、use-doc-library、路由、认证、详情页、共享组件或其它页面。需要白名单外改动时如实报告阻塞。

## 已确认约束

- `useDocLibrary` 已在筛选/排序改变时重置 visible，不能破坏。
- `isProfileCardName` 画像卡过滤、默认 collection → documents/tags 三查询依赖必须保留。
- P05/P13 已有 `SelectionActionBar`，必须复用。
- 页面目前已用 `?doc=` 读取 preview 意图，但尚未由选择写回 URL；用 `router.replace(...,{scroll:false})` 完整闭环，移除时清参。
- 默认 collection 很少变化：为该 query 加 `staleTime: 10 * 60 * 1000`，不要 sessionStorage。

## 必须完成

1. 选择模式：本地化 `aria-live` 横幅（点击选择/再次取消/ESC退出）；共享 `SelectionActionBar` 替换手写浮条，safe-area 与内容 padding；维持 buildDraftHref 与资产格式。
2. 迁移本页所有 `paper-list/pwc-empty/chip-clear/load-more/doc-collection-index-grid` 直接调用为组件内 Tailwind/token utilities；只有确定没有其它调用才能删 globals.css 定义，否则保留兼容别名且报告。
3. 预览 URL：显式预览时写 `?doc=<id>`；关闭或无有效选择时清该参数；刷新/分享能恢复；不得制造 history 噪音。
4. 行交互：取消 hover/focus 自动刷新预览；改明确点击行/缩略区预览。标题必须键盘可达（role=button/tabIndex/Enter/Space）并打开详情；预览与打开具区分的本地化 aria 名称。行内 tag chip 有 `aria-pressed`。
5. `DocPreviewRail`：桌面保留右轨并允许收起/合理宽度；移动 <lg 变为无障碍底部抽屉（约 85vh），ESC 可关闭、关闭焦点返触发元素。只使用项目现有依赖/组件，不能新增包。
6. 筛选 chips 的移除操作补本地化 `aria-label="移除筛选：X"`。
7. load more 融合行列表，按钮后的 live 区公告新显示数量；仍调用原 `loadMore`。
8. 默认 collection query 加十分钟 staleTime。
9. 新测试至少覆盖 URL 写回/恢复/清参、选择/ESC/action bar、标题键盘打开/行点击预览、chips aria label、loadMore live、移动预览抽屉语义、staleTime 与本页自定义类不再直接引用。

报告逐项映射、说明未运行命令、列风险与白名单。现在直接实施，完成后仅简洁总结。
