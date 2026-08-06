# 04 验证记录：Reference Presentation Catalog

## 验证范围

本任务是前端 A 级重构，未改后端、API、数据库、鉴权或部署配置。验证重点：

- kind presentation helper 的输出是否稳定。
- `BrowseModal` 图源预览行为是否保持。
- `MentionPopover` / `ReferenceTray` 迁移后 TypeScript 是否通过。
- diff 是否存在空白错误。

## 已执行验证

### 搜索检查

命令：

```bash
rg -n "kindFallbackIcon|kindDescription|kindLabel =|kindIcon =|RENDERABLE_DIAGRAM_ENGINES|TONE:|candidateSubtitle\\(" web/app/src/components/composer -g '*.ts' -g '*.tsx'
```

结果：旧本地规则只剩共享 `referencePresentation.tsx` 与调用点。

### 聚焦 Vitest

命令：

```bash
cd web/app && npx vitest run src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts
```

结果：

- 3 个测试文件通过。
- 7 个测试用例通过。

覆盖点：

- registry label 优先级。
- fallback description。
- registry icon 优先与 fallback icon。
- candidate subtitle 优先级。
- chip tone。
- renderable diagram engine policy。
- BrowseModal 继续用 `GraphRenderer` 渲染 diagram source，不请求过期 thumbnail。

### TypeScript

命令：

```bash
cd web/app && npx tsc --noEmit
```

结果：通过。

### Diff 检查

命令：

```bash
git diff --check
```

结果：通过。

## 未执行验证

- 未启动前端 dev server 做真实页面冒烟；本轮不改变交互和视觉布局，主要是展示 policy 的代码位置收敛。

## 结论

验证通过。Reference kind presentation 规则已集中到共享 Module，现有 Composer 展示路径保持可用。
