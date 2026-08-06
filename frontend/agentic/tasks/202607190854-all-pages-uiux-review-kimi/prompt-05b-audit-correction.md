# Codex 批次三事实与零功能损失门禁

继续同一 Kimi K3 session。P21—P30 的章节/数量结构基本达标，但 Codex 已逐段对读源码，发现多处现状误判、未展开依赖与会造成能力损失的方案。请只编辑既有 `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md`，不得改其他文件、不得调用子 agent、不得启动服务或运行测试。

先完整读取下列直接证据，再修正文档；不要根据本 prompt 机械替换：

- `src/components/paradigms/{ParadigmViewTitle,ParadigmSpaceCard,linked-assets}.tsx`、`src/components/hf/FilterRail.tsx`、`src/app/providers.tsx`
- P24/P25 的四个发送端、`draft-page.tsx`、`fusion-page.tsx` 与两个 Canvas
- `src/components/studio/{StudioShell,CanvasPane,FileTree,AiPanel}.tsx` 中相关完整逻辑、`src/app/(dashboard)/studio/page.tsx`、`SpaceStudioView.tsx`、现有 studio/composer tests
- P28—P30 三个 page、`src/components/viz/{BarRow,Donut,StatTile}.tsx`、`src/lib/utils.ts`
- `src/lib/api/domains/agent.ts`，以及后端 `code-scalpel/pkg/api/agent/handler.go:1211—1328`、`internal/models/user.go`、`pkg/authz/admin.go`

必须修正以下门禁项。

## P21—P23

1. `ParadigmSpaceCard` **已经**有 `aria-expanded`，并且绑定实例真实链接由 `ParadigmSpaceCard.tsx` + `linked-assets.ts` 生成，不在 `space-page.tsx`。删除“需要 aria-expanded”与错误文件落点，把可执行升级改为真实缺口，例如为 disclosure 增 `aria-controls`/稳定 region id、错误态重试；删掉“逐卡核查/hover 解剖核查统一”这类不确定动作。
2. `ParadigmViewTitle` 当前页是 `<h1>`、另一侧才是 `<Link>`，不是两个 tab；不要无依据要求当前项 `aria-current`。准确评估并保留现有标题/链接语义。
3. P19 与空间页 queryKey 在 kind+origin=all 时确实同形，但全局 `staleTime` 是 60 秒；验收应是 60 秒新鲜窗内复用缓存不阻塞，过期后可后台 refetch，不能绝对声称“零二次请求”。
4. diagram engine facet 只有 `kind==='diagram' && engineValues.length>=2` 才显示；正文/验收必须带 ≥2 个不同引擎的 fixture，不能声称所有 diagram 数据态必有 engine 段。`FilterRailItem` 已支持 `icon: ReactNode`，写清复用 `ENGINE_META` 的准确落点，不要虚构要改 FilterRail 基础能力。
5. P23 的摘要截断不要以仅 hover 可见的 `title` 当最终 a11y 方案；移动/键盘不可达。定为可聚焦 disclosure/展开摘要或明确的可访问说明。文档实例深链落点改到真实组件。

## P24—P25

6. 删除“>20 截断”“ids≤10 截断”等无后端契约的硬上限。三个列表发送端当前都允许任意圈选，静默/强制截断是功能损失。给出两阶段根治：前端 v1 对正常 URL 保持兼容，超出 URL 预算时使用 session-scoped selection key 完成同标签页交接并明确不可分享；长期可登记后端 selection/draft token 或 batch endpoint 以恢复大选择的可分享性。无论哪一阶段都不得丢选中项。P25 请求使用有界并发（例如 4 路）+ `allSettled`，不得用截断代替背压。
7. 删除 `window.history.length > 1` 判断——它不能证明上一页属于本应用/本流程。让 P05/P13/P15/P19/P21—P23 发送端附带经 `safeRedirect` 归一化的站内 `from`，Canvas 取消动作去确定的 `from`；非法/缺失时回落 `/paradigms`。列出准确发送端文件，并保留现有 query 向后兼容。
8. 删除 P24 “通常数十秒”这类无运行数据的时长陈述；用不承诺秒数的阶段状态/已耗时计时与取消/重试语义。
9. P24/P25 参数损坏、部分失效和超长 handoff 的验收必须覆盖“零选中项丢失、无错误空态闪烁、取消目的地确定”，并保持各自 6+6。

## P26

10. 当前 `src` 中除 manifest 外没有运行时代码 literal 消费 `/skills`；“Cody/market/旧收藏”仅是 redirect 文件里的历史注释，不能写成已验证的当前消费者。保留 307 alias 与 module manifest 价值，但把验收 #4 改为可执行兼容契约测试，不声称当前 Cody 仍指向 `/skills`。P26 的 2 实现 + 4 验收结构可保留。

## P27

11. 补齐“标签页/模式切换”评审：Studio 没有多文件 tabs；CanvasPane 只有按文件类型出现的 reading/source/preview 等模式按钮，目前无 `tablist/tab` 或 `aria-pressed` 选中语义。先判断应保持单文件模型还是引入有限 open-file tabs，并给出实施级结论；至少要把现有模式切换的选中语义、键盘和移动端纳入实施/验收。
12. 修正上传事实：`/studio` 只传 `enableDeepLink`，`allowUpload` 默认 false，所以正式 P27 当前在个人和 codeset scope 都不显示上传；`SpaceStudioView` 才显式传 `allowUpload`，且同时是 readOnly。页面使命/问题/方案不能声称 P27 当前“只在项目空间可上传”。若建议在 P27 codeset scope 开启，写清 `SpaceStudioStore` 能力判定与个人空间 disabled 说明，不伪装成现状。
13. 不得在 `aiBusy` 时锁死切文件：AiPanel 已在 node 变化时 abort in-flight 流并清 busy（D-1），切换能力是既有功能。升级应保留“可切换 + 明示会终止当前生成/给出状态反馈”，不能用锁定造成能力损失。
14. 保存状态是 `CanvasPane` 头部集中实现，不是“依赖各编辑器”；折叠按钮 title 已按 zh/en 条件切换，只是内联双语而非仅英文。修正事实表述。
15. `AiPanel`/Composer 建议必须基于真实行为（busy 时 Composer 已 disabled、引用 chips 已存在、node 切换 abort）；不要把已有能力当新增。测试落点不得只写 `src/__tests__/`，列出准确新/既有 test 文件，并保持 P27 至少 10+10。

## P28—P29

16. P28 六张 KPI 在 md 三列正好两行，不存在“末行三张留白”；删除。列表查询在 loading/error 时数组 fallback 为 `[]`，KPI 会显示 0，不是统一 `—`；运行时配置卡才显示 `—`。准确区分 skeleton/error/真实零值。工作流 redirect 不只 KPI：`recentChanges` 中 workflow href 也指 `/tack/workflows`，实施项必须两处一起直链 `/tack/skills?mode=strategy`。
17. `BarRow` 已直接显示 label/value，`Donut` 已有右侧文字图例和 circle `<title>`；删除“无图例、颜色唯一编码”的误判。真正的 a11y 缺口是 Donut `role=img` 的 `aria-label` 只有 centerLabel（如“条”），可改为标题关联/汇总描述；装饰条/色块要与可读文本明确关系。日期工具准确写 `src/lib/utils.ts#formatDate`。
18. P29 的 mutation `isPending` 传给每一行，当前点一行会让全部行按钮 pending/disabled；补为真实 UX 问题并落到按 `toggleMutation.variables?.id` 或 per-row pending。删除“hook 量级小所以无分页合理”的无数据判断；以当前 API 无分页为事实，给压力阈值/后端分页请求而非猜量级。

## P30

19. 删除“路由编辑本地累积、按区整对象提交/误改一处全量写回”的错误结论。实际 `RouteRow.onChange` 立即 `mutate({[component]: provider})` / `mutate({[toolName]: provider})`；后端 handler 遍历收到的 map 并逐项 `SetBinding/SetToolRoute`，是一项式增量更新。真实问题是全局 `isPending` 会禁用该区所有 select、立即提交缺少行级 pending/失败归属，而且变更仅影响新 session（后端注释）；据此重写。
20. 增加最高优先级权限 UX：generation/embedding/flags/provider-bindings/tool-routes 六类写入端点后端均 `requireAdmin`，但前端搜索不到 `is_admin/can_manage`，P30 对所有登录用户展示可写控件。根治建议必须包含后端 capability（如 `can_manage_runtime_config`）随配置或 `/me` 返回、前端非管理员只读并说明影响范围；在 capability 落地前，403 要转为明确“仅平台管理员可修改”且锁定后续写入。登记为后端请求，禁止前端猜角色。
21. `toolRoutesData` 查询失败目前会让整段静默消失；配置 query 与 tool-routes query 要分区错误/重试，不能只验 `getConfig`。
22. 完整读取页内 Field：Text/Number/Select/Secret 的包裹 label 已有关联，不能写“未逐一展开”；真实 gap 是 `ToggleField` 把 `<button>` 嵌在 `<label>`、RouteRow `<select>` 无关联 label、feature flag toggle 无可访问名。给确定的 `role="switch"` + `aria-checked`/`aria-labelledby` 方案。
23. 非 boolean feature flag 当前仅显示只读 `Tag`，没有“非法输入”问题。若要编辑 number/string，必须依赖后端返回 schema/type/range；前端不能从当前值猜完整约束。v1 保持非 boolean 只读，boolean switch；把 typed schema 列后端请求。生成/Embedding 数值字段则补真实范围校验与错误文案。
24. 补齐内联英文 `Save/Saving`、SecretField `leave blank to keep` 的 i18n，以及 per-field validation；保持 P30 至少 7+7，可增加实施项。

完成后：

- 更新每章所有相互引用，不能让旧结论残留在 UI/UX/a11y/实施/验收任一处。
- 对 P21—P30 搜索 `逐卡核查|window.history.length|截断为 20|截断为 10|通常数十秒|Cody 导航动作目标|末行三张留白|无图例|量级小|按区整对象提交|未逐一展开|aiBusy.*锁`，必须零残留。
- 保持覆盖矩阵、P/D 标题和 P31 以后占位不变；只输出逐页修正、读取证据、数量门禁与 git 写入边界。
