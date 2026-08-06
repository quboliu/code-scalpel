# 方案设计

## 候选方案

### 方案 A：保持现状，只补 UI 测试

- 做法：不抽 module，通过渲染 `Composer` 模拟候选选择与删除。
- 优点：改动少。
- 缺点：规则仍藏在 `Composer.tsx`，测试路径重，失败时难区分是候选查询、浮层渲染、键盘事件还是引用规则问题。

### 方案 B：抽出引用选择 hook + 纯函数

- 做法：新增 `useReferenceSelection.ts`，暴露纯函数和 hook。
- 优点：纯函数覆盖核心规则；hook 负责把规则接到 React state 与回调；`Composer.tsx` 只持有返回的 action。
- 缺点：新增一个 module，需要控制 interface 不要把触发片段删除、弹层关闭等 UI 副作用塞进去。

### 方案 C：抽出完整 Composer reference runtime

- 做法：把候选查询、候选选择、浏览全部、托盘删除都放到一个 hook。
- 优点：`Composer.tsx` 更薄。
- 缺点：会把 `useCandidates`、`BrowseModal` 状态、引用增删规则耦合在一起，interface 偏宽，本切片风险较高。

## 最终方案

采用方案 B。新增 `useReferenceSelection.ts`：

- `candidateToComposerReference(candidate)`：把 `GroupedCandidate` 转为 `ComposerReference`。
- `appendComposerReference(references, ref)`：按 `kind + id` 去重追加。
- `removeComposerReference(references, ref)`：按 `kind + id` 删除。
- `useReferenceSelection(...)`：接收 `references`、`candidates`、`onReferencesChange`、`onAfterConfirm`，返回 `confirmReference`、`selectReferenceCandidate`、`removeReference`。

`onAfterConfirm` 由 `Composer.tsx` 提供，负责删除触发片段和关闭 trigger。这样引用选择 module 不需要知道 textarea、trigger 或 DOM focus。

## 实施切片

1. 新增 `useReferenceSelection.ts`。
2. 修改 `Composer.tsx` 使用 hook 返回的 action。
3. 从 `index.ts` 导出新 hook 与纯函数。
4. 新增 `composer-reference-selection.test.tsx`，覆盖纯函数和 hook 行为。
5. 跑目标测试与构建。
6. 重建 `frontend` 容器，并在真实 `/workbench/doc` 验证引用选择、去重和删除。

## 变更点

- `web/app/src/components/composer/useReferenceSelection.ts`
- `web/app/src/components/composer/Composer.tsx`
- `web/app/src/components/composer/index.ts`
- `web/app/src/__tests__/components/composer-reference-selection.test.tsx`

## Interface 与数据结构

不新增后端接口，不改变现有 props 或请求响应。

新增前端内部 interface：

```ts
type UseReferenceSelectionOptions = {
    references: ComposerReference[]
    candidates: GroupedCandidate[]
    onReferencesChange: (next: ComposerReference[]) => void
    onAfterConfirm?: () => void
}
```

返回：

```ts
{
    confirmReference(ref: ComposerReference): void
    selectReferenceCandidate(index: number): void
    removeReference(ref: ComposerReference): void
}
```

## 兼容性

- 去重规则继续使用 `kind + id`。
- 候选转引用继续使用 `{kind: candidate.kind, id: candidate.item.id, label: candidate.item.name}`。
- `BrowseModal` 仍通过 `confirmReference` 进入同一条确认路径。
- 确认引用后仍删除触发片段并关闭浮层。
- 删除 chip 仍只删除相同 `kind + id` 的引用。

## 回滚方案

如发现引用选择行为回归，可回滚本任务 commit。由于不改数据结构、不改 API、不改部署脚本，回滚只影响前端代码与任务文档。

## 验证方案

- 单测：
  - `npm test -- src/__tests__/components/composer-reference-selection.test.tsx ...`
- 构建：
  - `npm run build`
- 部署：
  - `docker compose -f deployments/docker-compose.yml up -d --build frontend`
- 服务检查：
  - `docker ps`
  - `curl -fsS -I http://localhost:3000`
  - `curl -fsS http://localhost:8080/health`
- 前端症状级验证：
  - 用 puppeteer 打开真实 `/workbench/doc`。
  - 输入 `@`，选择第一条引用，确认 chip 出现。
  - 再选择同一条引用，确认 chip 数量不增加。
  - 删除 chip，确认 chip 消失。
  - 收集 console error，要求为 0。
