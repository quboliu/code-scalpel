# 最终残留矛盾清零（第二次全局审计纠偏）

继续同一个 Kimi Code K3 会话。只编辑：

`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`

不得改产品源码、测试、其他任务文件或 skill，不得启动服务。

你上轮自报“未定案表达 0”，但 Codex 独立全篇审计发现多处旧分叉与跨章节矛盾，说明上轮扫描模式过窄。本轮必须修改正文、实施表、验收、风险、切片和映射中的所有同义旧句，不能只改一张表。

## 一、逐项采用以下唯一决策

### 全局与 P01

1. §2 基础错误态固定为**新建** `src/components/hf/ErrorState.tsx`；删除“复用 EmptyState 或新增 ErrorState”分叉。
2. P01 图片只采用 `next/image` + 真实宽高；性能段不得再写“或手写 width/height”。
3. P01 顶部导航收敛为 4 个真实、唯一锚点：`Code → #capabilities`、`Diagrams → #diagrams`、`Tack → #tack`、`Platform → #platform`。删除 Articles/Monitor/Market/Studio 四个重复落到 `#platform` 的入口；页脚产品链接同步只指真实锚点；验收改为 4 个唯一锚点，不再写 7 个。
4. P01 次 CTA 固定 `#capabilities`。当前无产品文档路由，顶部指向 backend README 的 Docs 链接本轮明确移除，不伪造替代 URL；登记内容请求不阻塞实施，不得保留“若无则下掉”。

### P02 / P03

5. 登录错误固定 `role="alert"`，删除 `aria-live` 二选一。
6. 匿名页**保留现有 Cody**，不改变挂载、不新增菜单项，并以 `src/__tests__/auth-pages.test.tsx` 回归。删除 P02/P03 性能段中“移除 Cody 可减 chunk”、P03 验收中“不再加载 Cody chunk”、顺序中的“待产品确认”等相反说法。
7. P03 i18n 明确更新仓库真实六个文件：`messages/en.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`、`zh.json`；不要写“其余 4 语言后续”。

### P04—P09

8. P04 `logoutAll` 固定使用共享 `ConfirmDialog`，删除“二次确认或键入确认”。
9. P05 搜索固定新建/使用 `hf/SearchInput.tsx`；错误态固定 `hf/ErrorState.tsx`。详情预取是已纳入项目：`CodesetCard` 在 `onMouseEnter` 与 `onFocus` 调 `prefetchQuery`，不得写“可选”。
10. P07 移动端固定**内联 disclosure**，不使用 drawer；删除“后续若需要抽屉”分叉，蓝图、实施表和验收统一。超长 Markdown 的 `content-visibility` 是未经量测且会影响大纲滚动同步的推测，本轮删除该建议。
11. P08 大文本已 `max-h + overflow-auto`，本轮不引入 `content-visibility`，删除“可考虑”。下载 pending 固定本地 `useState<artifactId | null>`，不 mutation 化。
12. P09 `ResponsivePaneDrawer` 的触发按钮和沉浸模式按钮都放入 `FilesTopbarControls`；删除“底栏或顶栏”“移入 topbar 或固定安全位”。

### P10—P16

13. P10 `CardsShellMessage` 跟随全局主题：亮模式白底/灰字/accent，暗模式使用暗 token；只有 cards 主画布保留 cards 主题。`useMapGeoJSON` 的 `staleTime` 固定 10 分钟，不写 5—10 分钟。
14. P11 轮询微指示固定放进 `RunSummaryBanner`，不放页头。
15. P12 明确给 `StudioShell` 新增 `toolbarActions?: ReactNode` 扩展槽，`SpaceStudioView` 通过该槽放 Lexicon 触发器；不得写“若壳支持扩展位”。文件删除固定 `ConfirmDialog`，验收不得写“若按 #5”。
16. P13 列表语义固定 `role="list"` + item `role="listitem"`；第 200 条后的数据使用“加载更多”按钮累积页，不使用分页器；reindex 固定 React Query `refetchInterval` 轮询至状态就绪后停止并 invalidate 一次。
17. P14 性能段、实施表、验收统一为 350ms 自动防抖；无手动模式。恢复存档固定同时恢复 `template_body/source` 与 `theme_config.params`；无“保留当前参数/按选项恢复”。v1 保留 textarea，只补 aria 与 token；删除“中期评估 CodeMirror”悬空任务。
18. P15 自定义类迁移固定为组件内 Tailwind utilities，`globals.css` 兼容别名仅保留至调用方全部迁完；默认 collection 查询固定 React Query `staleTime: 10 分钟`，不使用 sessionStorage。
19. P16：
   - 新建并使用 `src/components/hf/PaneRailChrome.tsx`，不得写“抽一个或统一修复”；
   - 移动大纲/右轨固定复用 P09 的 `ResponsivePaneDrawer`，不要声称与 P07 内联 disclosure 同模式；
   - 非 owner 空文档固定显示“此文档暂无内容”，无编辑动作；
   - `runExtraction` 固定显示“Agent 正在处理，耗时取决于文档长度”，不得写 N 秒或文案待定；
   - 验收补运行中不可重复触发、失败可重试。

### P26—P33

20. P26 回归固定在现有 `e2e/nav-alignment.spec.ts` 新增断言，删除“若未覆盖”“或新增断言”。
21. P27 `SpaceSwitcher` 固定用既有 `ui/Tooltip` 解释个人/项目空间，并在树头部持续显示当前 scope；不做一次性 coachmark，不依赖原生 `title`。
22. P28 日期固定既有 `formatDate`，不得再写相对时间二选一；Donut 固定生成包含各分段名称与数值的 `aria-label`，不采用 `aria-describedby` 分叉。
23. P29 hooks 列表：`≤100` 保持普通 map，`>100` 使用已安装的 `react-virtuoso`；删除 `>50 content-visibility 或分批渲染`。实施表与验收要明确阈值和 DOM 数量验证。
24. P30 `ToggleField` 固定 `role="switch" + aria-checked + aria-labelledby`，删除 `aria-pressed 或 role=switch`。
25. P33 内置/用户技能固定做 facet：使用共享 `Pill`，三项“全部/内置/用户”，按真实 `owner_id` 是否为空派生；不要写“分组头或 facet”。

### D / E / 跨页面章节

26. D1 风险段删除 middleware header 备选，只保留 client `usePathname`；实施顺序只能引用现有 #1—#5，不得出现不存在的 #6。
27. D3 监控定案：前端 v1 不引入 Sentry/新 SDK，只保留 `console.error + digest`；post-v1 若建设上报通道另立产品任务。删除“是否接 Sentry 属产品决策”的当前未定表达。
28. E9 所有位置统一“网关 5xx 或超时，取决于具体失败”，删除“502/超时”。
29. T2 中仍残留的 P30 旧方案必须全部删除：不得再有 `fail-closed 默认只读`、`P30 只读默认可能隐藏管理员写入`、`P30 非管理员见只读`。唯一验收：阶段 1 保留现有控件，真实 403 后锁定相应区；阶段 3 capability false 才预先只读，unknown/旧后端保留服务端授权行为。
30. §6.7 标题不得再称“后端请求均不阻塞前端 v1”；改为“按阶段标注阻塞性”，B1 明确只阻塞 P30 阶段 3，阶段 1 不阻塞。

## 二、继续清理实施表中的真实分叉

机械扫描所有文件级实施表和验收标准。以下同样必须定案：

- P10/P11/P13/P15/P16/P27/P28/P33 已按上文选择，不得留旧句。
- 逻辑条件可以保留，例如“loading 或 error 渲染各自状态”“失效或无权限”；TypeScript union、测试输入条件不算方案分叉。
- 任何决定实现位置、组件、交互、阈值、文案、测试文件的语句，不得含“或新增/或改/或换/或加/或提供/或统一/可考虑/可选/待确认/待产品/文案待定/再定”。
- 不要为了扫描数字好看删除有价值内容；要把它改成单一方案，并同步分析、表格、验收、风险、切片。

## 三、放行自检必须诚实

修改后执行并报告：

1. P=41、D=5、E=11、覆盖矩阵=46；内部链接 broken=0。
2. 每个完整 UI P 页实施项 ≥6、验收 ≥6；P06/P26/P35 redirect ≥2+4；D1—D5 ≥5+6。
3. 对以下模式全篇扫描并逐个列出剩余命中及为什么不是未定案，不能只报一个虚假 0：
   - `复用.*或|或新增|或改|或换|或加|或提供|或抽|或统一|或相对|或手动|或按选项`
   - `待产品|需确认|文案待定|可考虑|可选|产品决策|再定`
   - `默认只读|fail-closed 默认只读|502/超时|middleware header|300—500|5—10min`
4. 定点检查：Cody 跨章节只能是“保留”；P14 只能是 350ms + source/params 一体恢复；P30/T2 只能是三阶段兼容方案。
5. `git status --short` 仍只能有本任务目录；产品代码零变更。

完成后先写入主文档，再回复实际修改章节、扫描命中和未解决项。不要修改本 prompt。
