# 交付总结与闭环说明

## 任务目标

去掉 `layerIdForPackage` 中对 code-scalpel 专属目录名的硬编码，改为按 package 路径顶层段（`split('/')[0]`）通用分组，使 native CodeGraph 的任意项目可正确显示多个 layer。

## 实施内容

### 核心变更：`cardsModel.ts`

旧实现（17 行）：一系列针对 `agentic`/`web`/`internal`/`pkg`/`cmd`/`deployments`/`docs`/`tests` 的 if 分支，任何不匹配的 package 一律返回 `'Project Support'`。

新实现（7 行）：
```typescript
function layerIdForPackage(packageId: string): string {
    const parts = packageId.split('/').filter(Boolean)
    if (parts.length === 0) return 'Other'
    const segment = parts[0]
    return segment
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
}
```

### 测试更新：`ua-cards-model.test.ts`

此文件是唯一直接调用 `buildUaCardsModel`（进而调用 `layerIdForPackage`）的测试文件。更新了 5 个字符串：
- `'layer:Shared Packages'` → `'layer:Pkg'`（pkg/rag 的顶层段 prettified）
- `.get('Shared Packages')` → `.get('Pkg')`（2 处）
- `'portal:layer:Web App'` → `'portal:layer:Web'`（web/app 的顶层段 prettified）
- `targetLayerId: 'Web App'` → `targetLayerId: 'Web'`
- `target: 'portal:layer:Web App'` → `target: 'portal:layer:Web'`

cross-layer portal 测试（pkg/rag vs web/app）在新命名下 `Pkg ≠ Web`，仍属不同层，语义保持。

其余测试文件（tour-highlight、domain-mode、chat-context 等）均使用直接构造的 layer fixture，不经过 `layerIdForPackage`，无需修改，全部 pass。

## 验证结果

- `npm test -- ua-cards`：58 个文件 / 259 个用例全绿
- `npm run build`：TypeScript 编译通过，无新增 error

## 状态

**已闭环**。等主持 agent 做 live 截图验证（native 结构图从 1 层"Project Support"变为多层）后完全收口。
