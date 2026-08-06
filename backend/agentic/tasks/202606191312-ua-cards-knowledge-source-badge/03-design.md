# 03 方案设计

## 1. 候选方案

| 方案 | 描述 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- | --- |
| A | 只把 fallback 写进 WarningBanner | 复用现有 warning | missing fallback 会显得像错误 | 不采用 |
| B | Knowledge canvas 中显示来源 badge | 用户一眼可见，语义清晰 | 需要新增样式与 locale | 采用 |
| C | 做完整来源详情面板 | 信息最全 | 超出本轮范围 | 后续 |

## 2. 最终方案

- `CardsGraphPage` 新增 `knowledgeSourceStatus` state，保存 fetch result status。
- `CardsGraphView` 新增 prop `knowledgeSourceStatus`。
- Knowledge 模式右下角显示 `knowledgeSourceBadge`：
  - `loaded`: `UA native`
  - `missing`: `Projected fallback`
  - `invalid/request_error`: `Degraded fallback`
- badge 显示当前 graph stats：nodes / edges。
- 中英文 locale 补齐。
- focused test 覆盖 badge 文案选择函数。

## 3. 实施切片

1. 任务文档。
2. source status 透传。
3. badge 文案 helper + UI。
4. focused tests。
5. build/deploy/live smoke。

## 4. 兼容性

- 不改变 API 请求顺序。
- 不改变 native/fallback graph 选择逻辑。
- 不改变 WarningBanner 的异常展示。

## 5. 回滚方案

回滚本任务提交即可移除 badge，恢复旧 UI。

## 6. 验证方案

- focused test
- `npm run build`
- 部署前端到 3000
- desktop/mobile live smoke
- 真实浏览器检查 Knowledge badge 显示 native 状态
