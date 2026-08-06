# 04 验证

## 测试运行结果

### ua-cards-model 专项测试

```
> code-scalpel-web@0.1.0 test
> vitest run ua-cards-model

 RUN  v4.1.0 /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app

 Test Files  1 passed (1)
       Tests  6 passed (6)
    Start at  21:20:53
    Duration  1.13s (transform 85ms, setup 0ms, import 259ms, tests 183ms, environment 602ms)
```

通过测试用例（共 6 个）：
- 原有 3 个测试：全部通过（不退化）
- 新增测试 1：`renders all symbols in a low-degree package when per-package budget is applied` — 通过
- 新增测试 2：`caps rendered symbols to SYMBOLS_PER_PACKAGE_RENDER_LIMIT=128 when a package has more than 128 symbols` — 通过
- 新增测试 3：`total renderedSymbols equals the sum of per-package rendered counts` — 通过

### 全量 ua-cards 测试

```
> code-scalpel-web@0.1.0 test
> vitest run ua-cards

 RUN  v4.1.0 /home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app

 Test Files  59 passed (59)
       Tests  280 passed (280)
    Start at  21:20:58
    Duration  7.42s (transform 2.61s, setup 0ms, import 10.20s, tests 3.36s, environment 24.14s)
```

59 个测试文件、280 个测试用例，全部通过。无回归。

### 构建验证

```
> code-scalpel-web@0.1.0 build
> next build

  ▲ Next.js 14.2.35

   Creating an optimized production build ...
 ✓ Compiled successfully
   Linting and checking validity of types ...
```

- TypeScript 类型检查通过（`chooseRenderedSymbols` 签名从 `CardsSymbol[]` 改为 `CardsPackage[]`，类型全程有效）
- 构建产物正常生成
- Lint 警告均为无关文件的预存 react-hooks/exhaustive-deps 警告，不涉及本次修改

## 验收对照

| 验收标准 | 结果 |
|----------|------|
| 低 degree 包符号全部出现在 renderedSymbolIds | 通过（测试用例 1） |
| 超 128 符号的包渲染数量 ≤ 128 | 通过（测试用例 2） |
| `model.stats.renderedSymbols` = 各包渲染数之和 | 通过（测试用例 3） |
| 现有测试全部通过 | 通过（280/280） |
| `npm run build` 通过 | 通过 |
