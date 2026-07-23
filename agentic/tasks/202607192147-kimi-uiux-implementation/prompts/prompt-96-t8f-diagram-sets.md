# T8-F / P13：图集列表体验精修

你是本批次主实现者。请在当前独立 worktree 一次性交付 `/diagram-sets` 的完整 UI/UX 升级、专属测试与华文报告。保持既有亮色、克制圆角、语义 token 设计语言；不能牺牲现有瀑布流、抽屉、圈选或 Space 聚合功能。

## 禁令与边界

- 不得使用终端、Git、npm、测试/构建、浏览器、网络、Docker、服务/端口或子代理；不要声称执行过。
- 只可编辑：
  - `src/modules/diagram-sets/pages/list-page.tsx`
  - `src/modules/diagram-sets/pages/_components/DiagramMasonryGrid.tsx`
  - `src/modules/diagram-sets/pages/_components/SpaceDiagramSection.tsx`
  - `src/modules/diagram-sets/pages/_components/use-diagram-sets-query.ts`
  - `messages/*.json`（新增 key 必须六语严格对齐）
  - `src/__tests__/diagram-sets/diagram-sets-list-uiux.test.tsx`（新建）
  - 本 prompt 与 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8f-diagram-sets-implementation.md`（新建）
- 禁止改 `useDiagramSets` 共享 hook、API、抽屉、认证、路由、其它页面、全局 CSS。若某需求必须改白名单外共享件，报告事实阻塞，绝不越界。

## 已确认事实

- `useDiagramSets` 支持 `page` / `pageSize` 且响应有 `total`，当前列表硬编码 pageSize=200，存在真实第 201 条不可达问题。
- P05 已提供 `SelectionActionBar`；P13 必须消费它，而非复制 fixed bar。
- `ErrorState` / `Button` 已是统一反馈和按钮原语。
- 当前列表有 `h-[calc(100vh-3.5rem)]`、`max-h-[calc(100vh-7rem)]` 双魔数；必须改消费 `--topbar-h`。
- 当前 `DiagramMasonry` 必须保留；新列表视图是 a11y 替代，不可移除瀑布流。
- 保持 `buildDraftHref` 参数、抽屉打开/关闭、Space 文件跳 codeset Space、scope='mine' 和筛选/排序语义。

## 必须实现

1. 选择模式：可见且 `aria-live` 的本地化提示横幅，说明点击选择、再次点击取消、ESC 退出；共享 `SelectionActionBar` 替换手写浮条，safe-area 不遮内容、清除可用，保留提取范式逻辑。
2. 错误态：用 `ErrorState` 的结构化 title/description/error/retry，不留手写按钮。
3. 视图切换：工具栏或列表附近提供本地化“瀑布流/列表”切换，按钮 `aria-pressed`；瀑布流仍默认，列表视图以 `role=list/listitem`、DOM=视觉的单列顺序展示同一图集，卡片键盘可聚焦、Enter/Space 打开既有抽屉；不复制业务卡片逻辑。
4. 加载更多：通过 `page` 状态和现有 `useDiagramSets` 分页 API 让第 201 条以后可达；点击本地化“加载更多”后累积已加载页，而非覆盖；筛选查询/引擎/来源/tags 变化时重置第 1 页和累积数据；显示已加载/总量且无更多时不显示按钮。不要改共享 hook/API。
5. Space 聚合：`SpaceDiagramSection` 在可从现有返回数据得出 total/hasMore 时显示本地化“还有 N 项”及到各 codeset Space 的现有安全入口；若数据模型不能可靠得出，不伪造 N，写报告阻塞且至少补清晰的有限结果说明。
6. 高度：全部列表页 top/scroll max-height 消费 `--topbar-h`，删除 3.5rem/7rem 魔数，移动端保留自然滚动、瀑布流单列。
7. reindex：先只根据已存在 API 返回与卡片字段判断能否做状态驱动；只有证据充分才移除 1500ms setTimeout 并实现轮询/refresh。不能证实则不改逻辑，报告阻塞，绝不猜测后端状态。
8. 新专属 Vitest 至少覆盖：切换 aria/列表语义、键盘打开抽屉、选择横幅+ESC+操作条、分页 >200 后第201条可到达/查询变化重置、错误重试、topbar token、Space有限结果说明。

报告必须逐项映射、说明未运行命令、列出真实边界/风险。现在直接实现，结束时只简洁总结。
