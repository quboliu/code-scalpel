# T7-D · P10 Explorer：K3 自主实施任务

你负责本批的完整页面级精修。请自主读完给定范围、实现、写测试、自检和报告；我不会在中途给实现建议。完成后停止，等待 Codex 独立终审。

## 任务目标与固定事实

本批只处理 P10 的 **Explorer** 视图条目 #1/#2/#8/#9：

1. 工具条重组为语义工具栏；高频功能直接可见，低频功能进溢出菜单，但 **不得删除或弱化现有任何功能**。
2. Explorer 的所有用户可见硬编码中文（包括 panels、Console、Path finder、context menu、Cypher 模板、overlay、默认快照名称/提示）都必须改走六语 `messages/*` 的现有 `graph.*` 命名空间；不得改变 Cypher 查询内容、URL 协议、API 调用或业务数据契约。
3. 冷启动社区为空或失败不能只留空画布：有清楚的引导卡，指出可从左轨搜索/目录开始；失败须有重试。现有 notice 变成有成功/警告/错误可辨识的可访问反馈（成功不可继续用警告色伪装；读屏可获得通知）。
4. Explorer a11y：全部工具按钮有 locale `aria-label`；画布区域明确声明键盘等价路径为左轨实体列表（键盘聚焦条目、Enter/Space 可上图、分页/搜索可达），不假装 G6 canvas 已可键盘逐节点导航。
5. reduced-motion：尊重既有 `src/lib/use-reduced-motion.ts`，Explorer/G6 的非必要动画或布局过渡在减少动态偏好下关闭或即时；加载状态不得丢失语义。

## 已冻结源码事实（先验证，不能臆造）

- 目标 route `/codesets/[id]/graph?view=graph`，`ExplorerView.tsx` 使用 `useTranslations('graph')`；现有 `messages/{en,zh,ja,ko,ru,zh-TW}.json` 都有 `graph` 对象，已有 31 个同构 key。
- `writeExplorerURL`（`explorer/lib/urlState.ts:25`）是既有深链资产；其 `seed/depth/overlay` 协议、`replaceState`、保留其它 query 参数的行为都**不得改变**。
- 当前浮动工具条有 overview/fit/layout/undo/redo/completeEdges/filter/overlay/path/anomaly/snapshot/export/console/clear 等全部能力，且大量只是 icon+title。高频必须继续直接显示：overview、fit、undo、redo、completeEdges、filter；低频可进入既有 Radix `src/components/ui/dropdown-menu.tsx` 的 `⋯` 菜单：layout、overlay、path、anomaly、snapshot、export、console、clear。功能/data-testid 语义需保持可回归。
- 当前 custom panels 为 `panelOpen`：layout/filter/overlay/snapshot/export，`PathFinderDialog` 与 `ConsoleDrawer` 独立。面板 ESC 必须关闭且焦点回到原触发元素；溢出菜单交由 Radix 的 ESC/focus 语义。
- `ExplorerView` 当前 `notice: string | null` 自动 4 秒消失但没有 live 语义，且所有结果共用 amber。成功（保存/导入/补边/命中等）、警告（截断/无结果）和错误（失败）要有诚实、可区分的视觉与可访问语义，不能伪报成功。
- `ExplorerCanvas` 当前 G6 初始化未消费 reduced motion；可在这个组件内部使用既有 hook 或以最小 prop 传入。不要改 store、graph API、g6 数据模型或 URL state。
- `ConsoleDrawer`/`PathFinderDialog`/`ExplorerView`/`cypherTemplates.ts`/`overlays.ts`/`snapshots.ts` 都含用户可见中文。注释与 `snapshots.ts` 文件名 regex 中的 `一-龥` 不是 UI copy，无需删除；其余运行期 UI copy、placeholder、title、aria label、fallback error、模板 label/param label必须 i18n。
- 既有 `src/__tests__/codesets/graph-explorer-logic.test.ts` 锁住 store、算法、`renderTemplate` 和 URL 协议；这些行为必须保持。
- 不可启用/操作 `:3000`、服务、Docker、浏览器或任何部署。

## 允许读写范围（严格白名单）

只可读写：

1. `src/app/(dashboard)/codesets/[id]/graph/explorer/ExplorerView.tsx`
2. `src/app/(dashboard)/codesets/[id]/graph/explorer/components/ConsoleDrawer.tsx`
3. `src/app/(dashboard)/codesets/[id]/graph/explorer/components/ContextMenu.tsx`
4. `src/app/(dashboard)/codesets/[id]/graph/explorer/components/ExplorerCanvas.tsx`
5. `src/app/(dashboard)/codesets/[id]/graph/explorer/components/PathFinderDialog.tsx`
6. `src/app/(dashboard)/codesets/[id]/graph/explorer/lib/cypherTemplates.ts`
7. `src/app/(dashboard)/codesets/[id]/graph/explorer/lib/overlays.ts`
8. `src/app/(dashboard)/codesets/[id]/graph/explorer/lib/snapshots.ts`（仅为去除其用户可见默认名/locale 泄漏所需的最小兼容变更）
9. `src/__tests__/codesets/graph-explorer-logic.test.ts`（只在此批真实回归需要时）与新建的 `src/__tests__/codesets/graph-explorer-uiux.test.tsx`
10. `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json`（仅 `graph` 下本批新增同构 key）
11. 新建报告：`agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7d-graph-explorer.md`
12. 本 prompt（只读）

可读取但不可修改：`src/components/ui/dropdown-menu.tsx`、`src/lib/use-reduced-motion.ts`、`explorer/lib/urlState.ts`、`explorer/lib/explorerStore.ts`、`src/lib/api/domains/graph.ts`、P10 评审章节、当前 graph messages、相邻测试。

禁止：任何其他文件、API client、路由/page/layout、Zustand store、配置/依赖/锁文件、任务计划、commands.md；Git add/commit/push/rebase/merge/reset/checkout；subagent；服务/端口/浏览器/Docker/网络/部署。

## 实现判断与验收标准

- `role="toolbar" aria-orientation="horizontal"`，可见高频按钮与 overflow trigger 均有翻译后 `aria-label`；所有原有功能仍可到达。`layout/filter/overlay/snapshot/export` 触发的自定义面板按 Escape 关闭并返回触发器，不能因重组失去操作。
- 1024px 宽度工具条不会因为 15 个按钮水平溢出；低频进入可键盘操作的 dropdown。保留必要 `data-testid` 或以稳定可访问名替代后在测试中锁定。
- six locale 的 `graph` key-set 完全一致且新增 key 非空。静态扫描证明上述 Explorer 运行期用户文案不再含中文硬编码（允许注释与 filename regex）；不要将翻译表塞进源文件、不要留 `zh ? ... : ...`。
- 空社区与请求错误各有不同、可理解的引导/恢复状态；成功 notice 为 success 视觉，失败为 error；notice 有合适 `role`/`aria-live`，无需弹出噪音。
- reduced-motion 有可测试的明确路径（例如传给 G6 的 animation flag、CSS motion-reduce 或两者），不能仅写注释。
- Canvas 旁有短、翻译后的键盘等价说明；左轨可用原生 button/input 保持键盘 Enter/Space 上图，不能宣称 canvas 可逐点键盘导航。
- 新测试必须实际渲染 Explorer（可 mock G6/API），至少覆盖：toolbar/overflow 可达与 aria、冷启动 empty/error + retry、notice live/类别、i18n 文案/六语 key parity、reduced-motion 行为或明确 prop、键盘替代说明、URL deep-link helper 不变。原有 logic test 必须仍通过。

## 自检与交付

只运行必要的本批验证（不要跑全量 gate/build）：

```bash
npx vitest run src/__tests__/codesets/graph-explorer-logic.test.ts src/__tests__/codesets/graph-explorer-uiux.test.tsx
npm run typecheck
npx eslint "src/app/(dashboard)/codesets/[id]/graph/explorer/ExplorerView.tsx" "src/app/(dashboard)/codesets/[id]/graph/explorer/components/ConsoleDrawer.tsx" "src/app/(dashboard)/codesets/[id]/graph/explorer/components/ContextMenu.tsx" "src/app/(dashboard)/codesets/[id]/graph/explorer/components/ExplorerCanvas.tsx" "src/app/(dashboard)/codesets/[id]/graph/explorer/components/PathFinderDialog.tsx" "src/app/(dashboard)/codesets/[id]/graph/explorer/lib/cypherTemplates.ts" "src/app/(dashboard)/codesets/[id]/graph/explorer/lib/overlays.ts" "src/app/(dashboard)/codesets/[id]/graph/explorer/lib/snapshots.ts" src/__tests__/codesets/graph-explorer-uiux.test.tsx
git diff --check
git status --short
```

另以 Node 脚本校验六语 `graph` key-set 相同和新增 key 非空；明确记录输出。报告必须华文，逐项对照 #1/#2/#8/#9、列出每个 i18n 子面、测试数、写域、已知风险与禁止操作遵守情况。停止边界：报告写完、自检完成、不要开始 T7-E。
