# 命令与工具记录

## 文档信息

- Task ID: 202605200450-fix-llm-eof-retry
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `curl -X POST https://api.deepseek.com/v1/chat/completions` ×5 | 验 DeepSeek 连通性 | ✅ 5/5 返回 401（连接正常，EOF 是间歇性） |
| 2 | `grep http.Client/Do/retry pkg/generation/openai_compatible.go` | 查重试现状 | ⚠️ 裸 http.Client，三处 Do 无重试 |
| 3 | 读 `Complete` / `doChat` / `doStreamSimple` / `CompleteChatStreamEvents` | 定位 3 个 Do 点 | ✅ 同模式 |
| 4 | Edit `openai_compatible.go` | 新增 `doChatRequest` 重试助手 + 改 3 处 | ✅ |
| 5 | `go build ./...` + `go vet ./pkg/generation/` | 编译验证 | ✅ |
| 6 | `docker compose build server worker` | 镜像重建 | ✅ |
| 7 | `docker compose up -d server worker generation-worker` | 重启 | ✅ |

## 失败 / 学到的

1. **Go HTTP 不会自动重试 POST**
   - keep-alive 连接池里的连接被对端空闲关闭后，复用它的 POST 会立即 EOF；
     GET 等幂等方法 Go 会自动重试，POST 不会 —— 必须应用层补重试。
2. **`Do` 的 error 与 HTTP 状态码是两回事**
   - `httpClient.Do` 只在网络/传输层失败才返回 error；HTTP 4xx/5xx 是正常
     `*http.Response`。所以「只对 Do 的 error 重试」天然不会重试 4xx/5xx、
     不会重复计费。
