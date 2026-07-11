# 04 部署与验证

## 构建与质量门

- `go test ./pkg/api/doccollection/ -run "TestPreview|TestEnrich"` 绿（新增 7 个用例：hash 稳定性/命中与 miss/脏数据容错/降级不缓存/LRU-2 与去重/大小护栏/patch 键隔离/enrich 终态语义）。
- `make gate` 全绿（覆盖率 45.5% > floor 45%）。
- `docker compose -f deployments/docker-compose.yml build server && up -d server` 热更部署。

## 症状级验证（真实 deployed 栈 :8080 + 浏览器 :8000）

| # | 场景 | 结果 |
| --- | --- | --- |
| ① | 同文档三连打 | 第 1 次 2.96s（miss，LLM 现算）；第 2 次 1.5ms / 第 3 次 6ms（`cached=true`），**约 2000 倍加速**；第 2/3 次 summary 逐字节一致（漂移根治） |
| ② | PATCH markdown 追加一行 | 下一次 preview 2.69s 重算（`cached=false`，hash 失效生效）；再下一次 1.4ms 命中新缓存 |
| ③ | psql 往 attachments merge 手工 `ai_summary` | 命中缓存同时 summary=手工值、`source=attachment`（最高优先生效）；`preview_cache.entries`=2（LRU-2 完好，live+旧版本共存，手工键与缓存键互不破坏） |
| ④ | 有图文档（1 图） | miss 3.49s → hit 13.7ms，两次 images 数组完全一致（图片提取+说明同样缓存） |
| ⑤ | 真实浏览器路径（Puppeteer 打 :8000，doc-collections 点击文章触发预览栏） | preview 响应 `cached:true`，console 0 错误 |

## 结论

验收标准（01 文档）5 条全部满足。前端零改动即受益（响应契约向后兼容扩展 `cached` 字段）。
