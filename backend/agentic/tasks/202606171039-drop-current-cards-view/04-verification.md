# 验证记录：撤掉旧 Cards 实现

## 静态引用检查

执行：

```bash
rg -n "CardsGraph|CardsMapLibre|cardsModel|cardsProjection|cardsMapLibre|view=cards|graph/cards" web/app/src
```

结果：无命中。代码层已经没有旧 Cards 入口、组件、模型或路径引用。

补充扫描 `agentic/tasks` 时仍会命中 PRD 与 Understand Anything 源码调研文档中的历史描述，这些是产品和研究记录，不参与构建。

## 单测

执行：

```bash
npm run test -- geojson-api
```

结果：通过。

```text
Test Files  1 passed (1)
Tests       1 passed (1)
```

## 前端构建

执行：

```bash
npm run build
```

结果：通过。Next.js 完成 production build、类型检查与静态页面生成。构建过程中出现若干既有 ESLint warning，未出现 Cards 删除造成的 import 或类型错误。

## 结论

旧 Cards 实现已从代码入口和实现目录移除，默认 graph 构建链路仍可通过。
