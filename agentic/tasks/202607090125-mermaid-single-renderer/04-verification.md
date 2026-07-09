# 验证

## 依赖

- `npm run typecheck` 首次失败：当前 workspace 未安装 `node_modules`，`tsc` 不存在。
- `npm ci --prefer-offline --no-audit --fund=false`
  - 成功安装依赖，未修改 lockfile。

## 单元 / 类型 / 构建

- `npm run typecheck`
  - 通过。
- `npm run test`
  - 119 个测试文件通过，610 个测试通过。
- `npm run build`
  - 通过。
  - 构建期间仅出现既有 ESLint warnings，未新增阻断错误。

## Mermaid 单入口 grep

源码树精确检查：

```bash
rg -n "renderMermaidSafely|safe-render|import\('mermaid'\)|mermaid\.initialize|from 'mermaid'|from \"mermaid\"" src
```

结果只剩：

- `src/lib/mermaid/render.ts` 的 `import('mermaid')`
- `src/lib/mermaid/render.ts` 的 `mermaid.initialize(...)`

## 覆盖点

- `src/lib/mermaid/render.test.ts`
  - 合法 source 返回 `{ ok:true }`，SVG 非空。
  - render 抛错时返回 `{ ok:false }`，并清理 body 直系 Mermaid 残留。
  - 并发 render 串行执行，theme key 相同不重复 initialize，theme 改变才重 init。
  - render 路径不 parse-first；`validateMermaid` 才调用 `parse`。
- `src/__tests__/components/graph-renderer.test.tsx`
  - 保留 GraphRenderer static preview 行为。
  - 保留 summary 模式 `Diagram preview unavailable.`，不泄露 Mermaid 原始错误文本。
  - 验证 Mermaid 初始化包含 `suppressErrorRendering:true`。

## 未做

- 未运行浏览器级污染探针；按任务约束，本轮不碰后端 / Docker，真实浏览器验收交给组长复跑。
