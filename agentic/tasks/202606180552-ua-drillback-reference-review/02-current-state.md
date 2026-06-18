# 02 现状分析

## 初步观察

在上一任务对照 UA `CodeViewer` 时，已初步看到当前本地 UA 源码中存在以下返回相关线索：

- `NodeInfo.tsx` 中有 `nodeHistory`、`goBackNode`、`navigateToHistoryIndex`。
- `store.ts` 中有节点历史和 `goBackNode` 类似动作。
- Cards 当前在 layer/detail drill-in 后，Header 已出现“返回概览”和“返回包”。

这些只是基于更新前本地源码的初步观察，不能作为最终结论。需要先更新 UA 本地 clone，再重新核查。

## UA 参考仓库更新结果

`ua-source-refresh-agent` 已完成更新：

- 路径：`/home/quboliu/WorkSpace/Test/Understand-Anything`
- 分支：`main`
- 更新前 HEAD：`470cc01dc5f9236a93eb704afdd479cd5db79710`
- 更新后 HEAD：`f6a4fa36ccaf5b7edbc50d2006ee07beaf488c5e`
- upstream：`origin/main`
- 状态：本地 `main` 已 fast-forward 到远端最新，工作区干净

最近 5 条 commit：

```text
f6a4fa3 2026-06-18 Merge pull request #466 from thejesh23/fix/understandignore-multi-language-test-patterns
83d3fb6 2026-06-17 fix(skills): prefer $PLUGIN_ROOT over relative path in generate-ignore.mjs
a0155c5 2026-06-16 refactor(skills): extract generate-ignore.mjs from SKILL.md inline one-liner
f5682bf 2026-06-16 feat(core): broaden .understandignore starter — C#/Java/Go test patterns
ba9ba1f 2026-06-16 Merge pull request #364 from smjeong84/feat/add-kiro-platform-support
```

## 待核查路径

- `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/store.ts`
- `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/NodeInfo.tsx`
- `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/Breadcrumb.tsx`
- `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/components/GraphView.tsx`
- `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src/App.tsx`

## 本仓库 UA 参考入口

已在主仓库创建本地软链接：

```text
agentic/references/understand-anything -> /home/quboliu/WorkSpace/Test/Understand-Anything
```

该 symlink 用于 dev-time 实时参考和验证，不提交到 Git；`agentic/references/.gitignore` 已忽略该链接。

可直接从主仓库读取：

```bash
git -C agentic/references/understand-anything rev-parse HEAD
sed -n '1,80p' agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/Breadcrumb.tsx
```

## UA 返回能力核查结果

`ua-drillback-review-agent` 基于最新版 UA 源码完成核查，结论如下。

### 返回上一节点 / 上一选中对象

UA 有该能力。

源码证据：

- `store.ts` 中有 `nodeHistory: string[]` 和 `MAX_HISTORY = 50`。
- `store.ts` 中有 `selectNode`、`navigateToNodeInLayer`、`navigateToHistoryIndex`、`goBackNode`。
- `NodeInfo.tsx` 顶部渲染 Back 按钮和最近 3 个历史节点按钮，分别调用 `goBackNode` 和 `navigateToHistoryIndex`。

限制：这是节点选择历史，不是浏览器历史；清空选中对象时不是回退节点。

### 返回上一个 drill-in 层

UA 没有通用历史栈。

源码证据：

- `NavigationLevel = "overview" | "layer-detail"`，只有两态层级。
- 当前层由 `activeLayerId` 表示。
- `drillIntoLayer(layerId)` 直接覆盖当前层。
- `navigateToOverview()` 只能回 overview。
- Portal 跨层也是直接调用 `drillIntoLayer(targetLayerId)`，不会保存上一层。
- `expandedContainers` 只是同层容器展开状态，不是 drill 栈。

结论：UA 能返回父级 overview，但不能返回“上一个访问过的 layer”。

### Breadcrumb

UA breadcrumb 是“展示路径 + 有限导航”：

- overview 时只显示项目概览。
- layer-detail 时显示 `Project > activeLayer`。
- 只有 `Project` 是按钮，点击 `navigateToOverview`。
- 当前 layer 名是文本，不可点击，也不能回上一个 layer。
