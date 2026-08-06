# 02 现状分析：后端安全与健壮性止血三子项

- Task ID: `202607082153-backend-hardening-p0`
- 级别: P
- 需求标题: 后端安全与健壮性止血三子项（N2/N4/N5）

## 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `internal/config/config.go` | 环境变量加载与 `ValidateSecurity` 启动校验 | 是 |
| `internal/config/config_test.go` | 配置加载与安全校验单测 | 是 |
| `pkg/generation/openai_compatible.go` | OpenAI-compatible 请求与既有重试逻辑 | 是 |
| `pkg/generation/anthropic.go` | Anthropic 请求与流式请求 | 是 |
| `pkg/api/render_proxy.go` | PlantUML/D2 渲染代理 | 是 |
| `pkg/api/render_proxy_test.go` | render proxy 路由与编码测试 | 是 |

## 当前调用链

```text
配置加载
  -> env.Parse
  -> applyS3Overrides / applyGenerationSecrets
  -> ValidateSecurity

生成请求
  -> OpenAICompatibleClient / AnthropicClient
  -> http.Client.Do
  -> 解析响应

渲染请求
  -> Router.registerRenderProxyRoutes
  -> proxyPlantUML / proxyD2
  -> PlantUML 或 D2 renderer
```

## 关键现状

- `MINIO_SECRET_KEY` 与 `NEO4J_PASSWORD` 默认值均为 `Admin123456!`；`weakSecretLiterals` 不含该值；`ValidateSecurity` 只校验 JWT、Hocuspocus、Internal token 与 CORS。
- `OpenAICompatibleClient.doChatRequest` 有 3 次线性退避重试，但未抽共享 helper，且 5xx 不在请求层重试；`AnthropicClient.doRequest` 与流式请求没有重试。
- `proxyPlantUML` 使用 `http.Get`，没有 request context 与超时；`proxyD2` 使用 `http.DefaultClient.Do`；两者都 `io.ReadAll` 完整响应且吞读取错误。`proxyD2` 先读完请求体后又从原 `c.Request.Body` 构造请求，再用 bytes 覆盖，逻辑脆弱。

## 上下游影响

- 上游：环境变量、外部 LLM provider、PlantUML/D2 renderer。
- 下游：服务启动安全边界、生成请求稳定性、图渲染接口的错误可见性与资源占用。
- 数据结构：无数据库结构变更。
- 部署：不修改 docker；production 部署需要显式设置强 MinIO/Neo4j 口令。

## 现状结论

当前实现不满足 `03-design.md` 的 P0 止血要求。后续按设计只在 `internal/config`、`pkg/generation`、`pkg/api` 内做根本解，并为每个子项补单测。
