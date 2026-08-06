# 需求分析：UA Cards Path / Focus source-aware parity

## 背景

Cards PathFinder 目前需要与 Understand-Anything 参考实现对齐，尤其是多 source 视图下的 path 计算、结果高亮和 reveal/focus 行为。当前任务只覆盖桌面端，用户明确移动端暂不做。

## 目标

- PathFinder 必须绑定当前 active source（`structural` / `domain` / `knowledge`），结果携带 `source` / `mode`。
- path result highlight 只作用当前 source，source 不匹配时必须清理或失效，不能误高亮其他 source。
- selected start node 必须按当前 source 解析：`structural` 使用 structural node，`domain` 使用 domain node，`knowledge` 使用 knowledge node。
- 点击 path result 步骤 reveal 时必须切回正确 source，并通过 active-view 合同 focus 对应节点。
- source 不支持或节点不足时 fail-closed，给出禁用原因，不 fallback 到错误 source。
- 补 focused Vitest，覆盖三类 source path result、source mismatch 清理、reveal callback。

## 非目标

- 不处理移动端 PathFinder。
- 不改 Tour / Learn / Export / Search / Command 相关功能。
- 不做部署、不 push、不跑 compose。

## 用户故事

- 作为 Cards 桌面用户，我在 structural / domain / knowledge 任一 source 中打开 PathFinder 时，希望路径只在当前 source 的图谱中计算和展示。
- 作为用户，我点击路径步骤时，希望系统自动回到该路径所属 source，并 focus 对应节点。
- 作为用户，我切换 source 后，不希望旧 source 的 path result 污染当前视图。

## 输入输出

- 输入：当前 active source、当前 source 下的节点/边、选中节点、PathFinder 查询模式。
- 输出：带 `source` / `mode` 的 path result、当前 source 的 path highlight、reveal/focus 回调。

## 影响范围

- 主要文件：`components/hooks/useCardsPathFinder.ts`、`lib/cardsPathFinder.ts`、`components/CardsPathFinderModal.tsx`、`lib/cardsViewTypes.ts`。
- 少量接线：`CardsGraphView.tsx` 中 path source、selected node、reveal/focus/highlight 接线。
- 测试：PathFinder 相关 focused tests。

## 约束

- 必须在独立 worktree `../code-scalpel-feat-ua-cards-path-focus-source-aware` 内工作。
- 必须使用 task-id `202606192324-ua-cards-path-focus-source-aware`。
- 完成后 commit，commit message 必须包含 `task:` footer；不 push。
- 不触碰已有无关脏文件，不改写其他 worker 的工作。

## 风险

- 多 source 节点 ID 可能存在同名或不同映射，若继续复用 structural selectedNodeId，会导致 domain / knowledge 路径错误。
- path result 与 active source 生命周期不一致时，可能出现跨 source 高亮污染。
- reveal 若只传 node id 不传 source，父层无法切回正确 source。

## 验收标准

- 三类 source 均能产生带 `source` / `mode` 的 path result。
- source mismatch 时 path result/highlight 被清理，不再污染当前 source。
- reveal callback 能携带正确 source 并 focus 目标节点。
- 不支持或节点不足时 PathFinder 禁用并给出原因。
- 相关 Vitest 通过；必要时 build 通过。
