# T9-E / P39：K3 自主设计与实施包（仅桌面）

你是 Kimi Code K3，主导 T9-E 的设计、实现、测试、报告。分支必须是 `feat/202607192147-kimi-uiux-lane-e-t9e-routines-r2`。先读计划 T9-E/P39、评审、现有 routines 源码与测试，源码事实优先。

目标（仅桌面，禁止新增移动端断点/抽屉/专项）：完成 P39 #3—#7：例程操作组清晰可达、运行格错误页级细条及真实口径、StatusStrip aria-label 含分布且回归所有消费者、创建表单 role=alert、精准测试。保留现有 mutation/确认与状态诚实，不虚构 API。

可写仅限 routines page/row/hook/create form、`src/components/viz/StatusStrip.tsx`、其直接测试、必要六语 messages、报告 `reports/t9e-routines-implementation.md`、本 prompt。禁止 API/路由/全局 CSS/配置/Docker/其它 T9/main/commit/push/deploy/服务端口/外网/子 agent。

运行相关 Vitest、typecheck、diff-check、六语同构和占位扫描；报告映射、证据、测试、风险。完成 T9-E 后停止，不进入 T9-F。
