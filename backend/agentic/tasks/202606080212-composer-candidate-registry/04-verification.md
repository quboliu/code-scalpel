# 04 验证记录：Composer Candidate Registry 深化

## 验证范围

本任务为前端 A 级重构，未改后端、数据库、公共 HTTP contract、鉴权或部署脚本。验证重点放在：

- 共享 Candidate Catalog 的候选 normalise 行为。
- 四个 surface registry 复用共享 fetcher 后的类型正确性。
- Composer 既有候选合并与 BrowseModal 预览测试不回退。
- diff 中无空白错误。

## 已执行验证

### 聚焦 Vitest

命令：

```bash
cd web/app && npx vitest run src/__tests__/components/composer-candidate-catalog.test.ts src/__tests__/components/composer-candidates.test.ts src/__tests__/components/composer-browse-modal.test.tsx
```

结果：

- 3 个测试文件通过。
- 8 个测试用例通过。

覆盖点：

- `codeset` / `document` / `writing_paradigm` / `diagram_paradigm` 候选映射。
- `diagram_set` engine 过滤与 Cody mine + builtin 合并去重。
- Code Agent `symbol` / `file` project-scoped 候选映射。
- Cody my-files 候选与 `fetchReferenceLabel` label lookup。
- 既有 round-robin 候选合并。
- 既有 BrowseModal 图预览与 kind 切换。

### TypeScript

命令：

```bash
cd web/app && npx tsc --noEmit
```

第一次执行发现 `CandidateItem.meta.description` 不能接收 `null`，已修正为显式 `undefined`。复跑通过。

### Diff 检查

命令：

```bash
git diff --check
```

结果：通过。

## 未执行验证

- 未启动前端 dev server 做真实页面冒烟；本轮没有视觉交互改动，且候选行为已由聚焦组件 / Module 测试覆盖。
- 未跑整个前端测试集；本轮触点集中在 Composer 候选，已跑相关测试与 TypeScript。

## 结论

验证通过。共享 Candidate Catalog 能维持既有候选行为，并把重复的资产候选 Adapter 逻辑集中到一个 Module。
