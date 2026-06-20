# 04 验证

**task:** `202606201057-ua-cards-domain-node-detail-lists`

## 测试结果

### 目标测试文件

```
npx vitest run src/__tests__/codesets/ua-cards-domain-info-panel.test.tsx
```

结果：11 个用例全绿（含 6 个新增用例）

```
✓ renders native domain metadata and navigable flow relationships
✓ renders domain entities as separate chips (not joined string)
✓ renders domain businessRules as independent list items
✓ renders domain crossDomainInteractions as independent list items
✓ renders flow entryPoint prominently and step cards that call onReveal when clicked
✓ step cards are disabled (not clickable) when onReveal is not provided
✓ renders native step source without leaking absolute job paths
✓ builds stable metrics and relation groups for native flows
✓ buildCardsDomainInfo exposes entityList, businessRuleList, crossDomainList as arrays
✓ buildCardsDomainInfo exposes flowSteps with revealNodeId for flow nodes
✓ CardsSidebar knowledge relation reveal > uses knowledge reveal instead of structural reveal for knowledge panel relations
```

### 关联领域测试

```
npx vitest run src/__tests__/codesets/ua-cards-domain-*.test.{ts,tsx} src/__tests__/codesets/ua-cards-parity-smoke.test.tsx
```

结果：5 个文件 / 16 个用例全绿

### 全量回归

```
npx vitest run
```

结果：**86 个文件 / 426 个用例全绿，无 skip，无警告**

## Build

```
npm run build
```

结果：Next.js 构建成功，无 TypeScript 错误，无 CSS Module 警告。

## 覆盖关键场景

| 场景 | 验证方式 |
|---|---|
| entities 独立 chip，不含 listSeparator | `expect(el.textContent).not.toContain('Invoice, Payment')` |
| businessRules 各项独立 `<li>` | `querySelectorAll('li').length === 1` |
| flow step 卡片 onReveal | `fireEvent.click` → `expect(onReveal).toHaveBeenCalledWith('step:capture-payment')` |
| step 卡片 disabled 无 onReveal | `btn.disabled === true` |
| metadataRows 不含实体/规则/跨领域 | `metaLabels` 不含 'Entities' 等 |
| flowSteps revealNodeId / sourcePath / lineRange | 直接断言字段值 |
