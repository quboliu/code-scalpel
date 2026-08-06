# 交付总结

本任务七项已闭环，详细逐项报告已写入 `/tmp/polish-d-report.md`。

## 变更说明

1. Cody 全局助手提示词收敛为专业克制的「顾问助手」口径，只改文案不改逻辑。
2. QA JSON 路径在 unified runner 可用时复用 SSE 的统一 QA loop，并折叠事件为兼容 `QAResponse`；同时补齐 SSE 服务入口的项目可读校验。
3. assetcore 新增 `07-published-version-constraints`，为三张资产头表补 `published_version_id` 索引与 PostgreSQL FK guard。
4. 符号册文件/符号截断阈值改为 worker 配置，默认仍为 400/1200，总默认 1600；截断时写 artifact meta notice 与 warning 日志。
5. `asset.published` payload 新增类型化 struct，发布方复用类型并保持现有 jsonb 字段兼容。
6. legacy JSON memory 的 `global` owner 修正为平台账户；新增 bootstrap 清洗迁移并修正导入逻辑防止复发。
7. 事件总线收敛只写报告，不改代码；建议分阶段收敛，ArtifactDispatcher 优先，LayoutPrecomputer 最后。

## 验证结论

- `GOCACHE=/tmp/go-cache go test ./pkg/api/graph ./internal/bootstrap ./internal/bootstrap/assetcore ./pkg/memory ./pkg/events ./pkg/assets ./pkg/lexicon ./pkg/artifact` 通过。
- `GOCACHE=/tmp/go-cache go build ./...` 通过。

## 闭环结论

需求已完成。未运行 git、docker、compose、live 栈，未连接数据库，符合用户约束。
