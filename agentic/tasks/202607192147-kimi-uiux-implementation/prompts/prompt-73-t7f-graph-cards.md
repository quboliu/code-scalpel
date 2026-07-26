# T7-F · P10 Cards 图谱自主实施（K3）

你是本 packet 的唯一实施者。以源码事实为准，自主完成本任务；不提问、不拆 subagent、不开始后续 T7-G。模型目标是 `kimi-code/k3`，当前 worktree 分支必须是 `feat/202607192147-kimi-uiux-lane-c-t7f-graph-cards`，集成基线为 `ce360f7c7dd5dc0b805984b48baf74706b38fdef`，冻结 main/origin-main 均为 `1e61a82a0959e99349fcc75ad23395fdf8ce41a6`。

## 目标与已冻结规格

目标 route：`/codesets/[id]/graph?view=cards`。本 packet 只实现 P10 Cards 的以下项目，基础设计语言保持不变：

1. **#4 状态壳亮化且与全站偏好一致。** `CardsGraphPage` 的 loading / empty / error 壳不得再无条件用 `dark-gold`。全站主题唯一真源是 `cs_theme` cookie，类型为 `light | dark`，默认 light；事实来源 `src/lib/preferences.ts`、`src/lib/site-theme.ts`、`src/app/layout.tsx`。状态壳应根据当前已解析全站偏好选择 Cards preset，并将该 preset/默认 accent 交给既有 `buildCardsThemeVariables`；全站 light 时必须为 `light-minimal`，dark 时可为 `dark-gold`。不要改 ready 后 Cards dashboard 自己的 localStorage 主题选择，也不要新造第二个全局主题存储。保留既有 loading/empty/error 文案、语义和布局。
2. **#6 locale memo 精准依赖。** `CardsGraphPage` 对 `buildCardsLocale(messages.cards)` 的 memo 依赖必须收窄到 `messages.cards`，不能保留整个 `messages` 对象，也不能重造 Cards 全局 locale 桥或 messages 内容。
3. **#9 reduced motion 是运行期完整行为，不是只加静态 CSS。** 复用既有 `src/lib/use-reduced-motion.ts`（不可修改）。偏好开启和运行时切换都必须让 Cards 所有程序化镜头移动为即时：CardsGraphView 自己的 `fitView`、结构 CardsGraphCanvas 的 `fitView`/`setCenter`/tour container 相关时长、Knowledge canvas 选中居中；Knowledge React Flow 的 animated edge 也必须关闭。只需碰到事实存在的动效，不能凭空扩大到不相关 toast/copy timer。保持动画偏好关闭时的现有行为。为可审计性，暴露稳定的测试观察点，并对初始和运行时切换写真实回归，不能只断言 hook mock 被调用。
4. **#10 Cards 深链 v1。** 支持 `?view=cards&node=<nodeId>`：
   - 只接受 `model.nodeToSelection` 中已存在的 node；模型准备完成后用既有 `revealSelection` / navigation 流恢复到正确层级和选中节点。
   - 无效或不存在的 `node` 不得抛错、不得伪造选中、不得污染其他 query 参数。
   - 用户在结构 Cards 图中改变可验证 selection 时，URL 必须以 `router.replace(..., { scroll: false })` 同步 `node`，保留 `view=cards` 和原有无关参数（例如 diff 相关参数）；清除选中时删除 `node`。
   - 实现须避免初始恢复和 URL 同步互相清空/死循环；浏览器 search 参数变化时应以当前 URL 为准恢复。
   - v1 **明确不持久化** `focusedNodeId`、侧栏/面板开合、filter、局部 localStorage 配置，也不把 knowledge/domain 的非 `nodeToSelection` 临时选中错误编码为 node 深链。

## 先读后写的限定范围

只读：

- `src/app/(dashboard)/codesets/[id]/graph/page.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/**`（包括 CSS、所有相关 Canvas、theme/locales/model/view types；先确认真实调用链）
- `src/lib/{preferences,site-theme,use-reduced-motion}.ts`
- `src/app/layout.tsx`
- 下列现有测试及其直接 fixture：`src/__tests__/codesets/ua-cards-{theme-engine,desktop-layout-parity,navigation-history,dashboard-shell}.test*`、`src/__tests__/codesets/graph-{map,explorer}-uiux.test.tsx`

禁止扩读完整 UI/UX 长文档、其他任务目录、其它仓库与无关页面。

## 严格写白名单

可编辑生产代码仅限（只有事实确有需要才改每个文件）：

- `src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphCanvas.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsKnowledgeGraphCanvas.tsx`
- `src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`
- `src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsThemeEngine.ts`

可编辑测试仅限：

- 新建 `src/__tests__/codesets/graph-cards-uiux.test.tsx`
- 或最小扩展 `src/__tests__/codesets/ua-cards-theme-engine.test.ts`、`src/__tests__/codesets/ua-cards-desktop-layout-parity.test.tsx`、`src/__tests__/codesets/ua-cards-navigation-history.test.tsx`

可新建/编辑交付报告仅限：

- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7f-graph-cards.md`

不得改 `messages/**`、`cards.module.css`、`cardsThemeRegistry.ts`、Graph dispatcher/page、Map/Explorer、全局 CSS/配置/依赖/锁文件/API client、commands.md 或任何不在上述白名单的文件。若白名单无法安全完成，报告事实和缺口，**不要越界**。

## 工程与安全边界

- 只用 `apply_patch` 编辑；不要以 Node/Python/sed/heredoc 重写文件。
- 不执行任何 Git 写：禁止 checkout/reset/restore/add/commit/push/rebase/merge/branch；只读 `git diff --check`、`git status --short` 可以。
- 不运行 lint、typecheck、Vitest、Playwright、build、Docker、服务、浏览器、网络请求或部署；这些由 Codex 之后独立执行。
- 不启动/停止端口，尤其不碰 `:3000`；不调用 subagent。
- 不删除既有功能、测试或 accessibility 语义；不做 API/URL 协议之外的重构；不要遗漏已有 `diffFiles`/`changedFiles` query 语义。

## 测试与可验收交付

在白名单测试中增加足够的回归，至少真实覆盖：

1. `cs_theme=light` 与 `cs_theme=dark` 下 loading/empty/error 状态壳的 preset 和 theme variables；默认/非法偏好解析仍为 light。
2. `messages.cards` 不变时无关 messages 容器变动不会重建 locale（可通过稳定引用/渲染行为验证，不写脆弱实现细节断言）。
3. reduced motion 初始开启时上述真实 Cards move 都传 0 时长/edge 不 animated；MediaQuery 运行时由 false→true 与 true→false 后，动作立即反映对应时长与 animation 行为。
4. 正常深链恢复（含层级）、无效 node 安全忽略、用户选中→URL replace、清除→删除 node、原有 `view=cards` 与无关 query 保留。断言 `scroll:false` 和 `nodeToSelection` 校验，而不是只测试字符串 helper。

测试必须避免把 Cards 全体复杂画布真实载入造成不稳定；只 mock 必要的 ReactFlow/动态 data source，仍让 route 层选择、真实 navigation hook、URL 同步和 callback 路径跑起来。不得修改既有 fixture 以迁就错误实现。

报告用华文，包含：逐项 #4/#6/#9/#10 对照；所读事实/保留契约；每个文件修改；深链状态机与 query 保留规则；动效调用清单和 runtime toggle 证据；测试文件/断言；实际写域；已知风险；禁止操作遵守；`git diff --check` 与 `git status --short` 结果。明确写出没有运行测试。

完成时只给简洁终端摘要并停止等待 Codex 审计；不要开始 T7-G。
