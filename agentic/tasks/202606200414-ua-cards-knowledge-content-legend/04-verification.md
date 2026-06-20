# 04 验证

## 测试命令
```bash
cd web/app
npm test -- --reporter=verbose \
  src/__tests__/codesets/ua-cards-knowledge-info-panel.test.tsx \
  src/__tests__/codesets/ua-cards-layer-legend.test.tsx
```

## 测试结果
```
Test Files  2 passed (2)
      Tests 12 passed (12)
   Duration 1.48s
```

### M2 相关测试（ua-cards-knowledge-info-panel）
| 用例 | 结果 |
|---|---|
| does not render content preview block when content is absent | PASS |
| renders content preview when meta.content is present and short (<= 1500 chars) | PASS |
| truncates content to 1500 chars and shows Show More button when content is long | PASS |
| expands full content after clicking Show More, and collapses on Show Less | PASS |

### X2 相关测试（ua-cards-layer-legend）
| 用例 | 结果 |
|---|---|
| shows all layers when the project has many layers (X2 scrollable legend) | PASS |
| renders all layers without truncation even beyond 3 | PASS |

### 既有测试（保持通过）
| 用例 | 结果 |
|---|---|
| renders native knowledge metadata for document nodes | PASS |
| groups outgoing and incoming knowledge relations from graph edges and meta fallbacks | PASS |
| renders a stable empty state when no relationships are available | PASS |
| reveals the target knowledge node when a resolved relation is clicked | PASS |
| renders layer count and layer items in overview mode | PASS |
| highlights the active layer and dims inactive layers | PASS |

## 构建验证
```bash
npm run build
```
结果：构建通过，无 TypeScript 或 CSS 报错。
