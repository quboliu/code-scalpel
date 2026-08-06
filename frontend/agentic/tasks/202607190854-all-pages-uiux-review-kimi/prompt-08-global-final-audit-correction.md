# 最终全局审计纠偏（只修主评审文档）

你正在续接同一个 Kimi Code K3 会话。请继续由你本人直接编辑以下主文档：

`agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`

这是最终放行前的全局事实与决策审计。只编辑上述主文档；不要修改产品源码、测试、其他任务文档或 skill，不要启动服务。保留已经完成并通过逐批审计的内容，只做必要的定点纠正与前后一致性更新。

## 冻结范围，不得改变

- 41 个物理 `page.tsx`，对应 41 个可导航模板：38 个完整 UI 页面 + 3 个重定向页。
- P01—P41、D1—D5、E1—E11 全部保留。
- 覆盖矩阵仍须是 46 个表面（P 41 + D 5），每项有有效内部锚点，并与实施映射一致。
- 不得新增占位、待定、二选一、建议后续讨论或模糊实施责任。

## 必须纠正的事实与唯一实施决策

### 1. D2 `global-error.tsx`：不得损失用户数据

- 删除任何“清空全部 `localStorage`”、清除本地数据或将其作为恢复手段的建议。P32 的本地池、默认项、绑定等数据必须保留。
- Next.js 14 的 `global-error` 接收 `reset`；主操作明确为调用 `reset()`，次操作才是整页重新加载。
- 增加错误 `digest` 展示/复制与上报建议，但不泄露敏感堆栈。
- `/` 不是另一个独立渲染路径：`global-error` 会替代根布局。不要把“返回首页”写成可靠恢复路径。
- 唯一交互：主按钮“重试”调用 `reset()`；次按钮“重新加载”调用 `window.location.reload()`；不清理任何持久化数据。
- 依据官方 Next.js 14 error 文件约定：`https://nextjs.org/docs/14/app/api-reference/file-conventions/error`。

### 2. D1 `not-found.tsx`：单一恢复架构与正确链路

- 修正旧路由链路事实：E6/E7 的 redirect 在 middleware 之前执行，因此请求是一次 308 到 `/diagram-sets*`，随后因目标不存在而 404；不是“两次重定向”。
- 保留服务端 `src/app/not-found.tsx`，新增客户端子组件 `src/app/_components/not-found-recovery.tsx`，由 `usePathname()` 获取当前路径；不要在 middleware 注入 header，也不要保留两种方案。
- 若 `document.referrer` 为同源且 `history.length > 1`，才显示可选“返回上一页”；主按钮固定 `/codesets`，次按钮固定 `/`。
- 确定新增 `e2e/not-found.spec.ts`，不要再写“复用或新增”。

### 3. D4 / D5：加载骨架必须共享，不得二选一

- D4 的 route-level `loading.tsx` 不覆盖客户端 React Query 的 `projectLoading`。唯一方案：抽取 `CodesetDetailLoadingShell.tsx`，由 route `loading.tsx` 与详情客户端加载分支共同渲染。
- 动效使用 `motion-safe:animate-pulse`，尊重 reduced-motion。
- D5 明确区分 route、dynamic import、视图内部三层加载的职责，避免同屏重复骨架；不得留下“删除或复用”二选一。

### 4. E 组：修正 Next.js 执行顺序

文档中的唯一正确顺序必须写为：

`headers → redirects → middleware → beforeFiles rewrites → filesystem routes → afterFiles rewrites → dynamic routes → fallback rewrites`

- 当前 `next.config.js` 的 `rewrites()` 返回数组，所以 E9/E10 属于 `afterFiles`。
- 保留核心结论：E2—E8 redirects 在 middleware 之前执行。
- 删除任何“redirects → filesystem → middleware → rewrites”的旧顺序。
- 依据官方 Next.js 14 middleware 文档：`https://nextjs.org/docs/14/app/building-your-application/routing/middleware`。

### 5. E6—E11：精确验收语义

- E6/E7 的迁移目标保持 `/diagram-sets*`；深链测试必须使用已知存在的迁移 fixture id，不能用任意 `abc` 后宣称 EmptyState 等于语义保留。
- E9 上游不可达时写“网关 5xx 或超时，取决于具体失败”，不要断言一定是 502。
- E11 拆成两个独立测试：
  1. 已禁用模块访问 `/market?tab=x`，middleware 重写到 `/module-disabled?from=/market`，验证 query 的 `from` 被安全覆盖；
  2. 直接访问 `/module-disabled?from=https://evil.example`，验证 P18 的 `safeRedirect` 回退 `/codesets`。

### 6. P30：能力切换必须零功能损失

当前后端还没有 `can_manage_runtime_config` 时，不能把管理员现有写能力预先隐藏成只读。改为唯一的分阶段 cutover：

1. 前端先补 403 错误处理与诚实提示，但保留现有输入、保存和恢复默认控制；服务端 `requireAdmin` 始终是安全边界。
2. 后端再发布 `can_manage_runtime_config`。
3. 能力值 `true` 时可编辑，`false` 时只读；字段未知、加载失败或旧后端未返回字段时，保留当前由服务端授权的行为，并显示“权限状态未知”提示，不得默认只读。

- B1 对“按能力预先切换只读 UI”是阻塞依赖；对“处理真实 403 响应”不是阻塞依赖。
- 更新 P30、跨页面依赖、切片、风险与验收中的所有相关表述，清除互相矛盾的旧说法。

### 7. 清除所有剩余二选一，采用以下唯一决策

- 基础错误态：新增 `src/components/hf/ErrorState.tsx`，不再写“复用或新增”。
- P01 图片：使用 `next/image`，填写资源真实宽高。
- P02 错误提示：`role="alert"`；匿名态保留现有 Cody，不放菜单项，并用认证回归测试覆盖。
- P05 搜索：使用 `src/components/hf/SearchInput.tsx`。
- P08 长 UUID：等宽、`break-all`、默认两行截断并提供显式展开；不得依赖 `title` 作为唯一信息入口。
- P09 窄屏：新增标准 `src/components/hf/ResponsivePaneDrawer.tsx`，内部复用现有 `ui/dialog`，不要手写 overlay，也不要留下“沿用 P07 或新增”。
- P12 删除确认：使用现有 `ConfirmDialog`，不要增加第四种模式。
- P14 搜索防抖固定 350ms；模板选择后显式确认；恢复 `source` 与 `theme_config.params`。
- P16 过滤控件使用 group + `aria-pressed`；保存时间使用持久化的绝对 `HH:mm`，不要相对时间。
- P26 回归落在现有 nav-alignment 测试。
- P28 日期使用既有 `formatDate`。
- P29：项目数 `≤100` 保持 map，`>100` 使用 Virtuoso；不采用 content-visibility 或手工 batch 二选一。
- `PaneRailChrome`：新增固定共享组件 `src/components/hf/PaneRailChrome.tsx`。
- Profile reader 响应式：普通内容在可用宽度压缩为两栏；表格类内容在中等至大屏宽度不足时水平滚动。不要保留“滚动或压缩”。

### 8. 验证门禁补全

在 §6.8 或等价的统一验证门禁中增加明确一行：

- 使用项目既有 `puppeteer-core` 对真实 deployed endpoint 走用户实际路径；执行 frontend-verify 的截图、DOM 几何量测、console error / pageerror 门禁；fixed/悬浮 UI 必须使用长滚动页面；不得启动、停止或改动受保护的 `:3000` 服务。

同时保持脚本事实准确：

- `npm run check` = lint + typecheck + test。
- `scripts/gate.sh` = lint + typecheck + OpenAPI drift + test + build + 条件触发 ST smoke。
- 全量 `npm run test:st` 是独立验收，不得写成 `gate.sh` 默认组成部分。

## 交付前自检

编辑完成后请你自己执行机械审计并在最终回复中报告真实结果：

1. P01—P41、D1—D5、E1—E11 数量和覆盖矩阵 46 行是否完整。
2. 文档所有内部锚点是否存在，broken link 必须为 0。
3. 主文档是否仍有占位、TODO/TBD、二选一、“待决定”“复用或新增”“删除或复用”等未定案表达。
4. D2 是否还有清数据、把 `/` 当独立恢复路径、或否定 `reset()` 的旧建议。
5. P30 是否还有 unknown/旧后端默认只读，或把 403 UX 错写为 B1 阻塞的旧建议。
6. 路由执行顺序是否只保留本 prompt 给出的正确版本。
7. `git status --short` 是否仍只有本任务目录，产品代码不得发生变更。

完成后简洁说明：实际修改了哪些章节、每项自检计数、是否存在任何未解决项。不要只口头承诺，必须先把修订实际写入主文档。
