# 04 验证

## 测试结果

### 单元测试

```
npx vitest run src/__tests__/codesets/ua-cards-fn-subtoggle.test.tsx \
                src/__tests__/codesets/ua-cards-detail-level.test.tsx
```

结果：**2 test files, 19 tests — 全部通过**

新增用例：
- `isFunctionSymbolKind` — 8 个用例，覆盖 Function/Method（true）及 Class/Struct/Interface/Variable/空字符串/Symbol（false）
- `CardsDetailLevelToggle Fn 子开关` — 6 个用例，覆盖：
  - detailLevel=file 时不渲染
  - showFunctions/onToggleFunctions 均未传时不渲染
  - symbol 档 + on 状态（aria-pressed=true）
  - symbol 档 + off 状态（aria-pressed=false）
  - 点击触发 onToggleFunctions 回调
  - custom 档不渲染

现有用例（ua-cards-detail-level.test.tsx 6 个）全部保持通过，无退化。

### TypeScript 编译

```
npx tsc --noEmit
```

结果：**变更文件零错误**。6 条 pre-existing 错误均在其他测试文件（ua-cards-code-source-api.test.ts、ua-cards-domain-mode.test.ts、ua-cards-filter-summary.test.ts、ua-cards-mobile-controls.test.tsx），与本切片无关，本切片前后数量不变。

### Next.js build

```
npm run build
```

结果：**exit code 0**，正常完成所有页面静态/动态预渲染，无 TS 报错。
