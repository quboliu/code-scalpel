## 验证结果

### 容器状态

部署后仅保留主服务：

```text
codescalpel-frontend -> 3000
codescalpel-server   -> 8080
```

`codescalpel-frontend-file-region-preview` 与 `codescalpel-server-file-region-preview` 已移除，`3002/8082` 不再提供服务。

### HTTP 验证

后端健康检查：

```text
curl -fsS http://127.0.0.1:8080/health
```

结果：

```json
{"service":"code-scalpel-api","status":"healthy"}
```

主图谱页面：

```text
curl -I -fsS http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

结果：HTTP 200。

预览端口：

```text
curl -I --max-time 3 http://127.0.0.1:3002/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph
```

结果：连接失败，符合预期。

### 真实浏览器验证

使用：

```text
agentic/tasks/202606160552-symbol-core-reveal-zoom/verify-symbol-core.cjs
```

打 `3000/8080` 真实部署验证：

- `symbol-core` 存在。
- `symbol-label` 存在。
- 旧 `symbol` layer 不存在。
- `ContextAssembler` 与 `NewContextAssembler` 从 z8.25 到 z22 均能查询到 `symbol-core`。
- `RunAnalyze` 从真实出现层级 z21.25 到 z22 均能查询到 `symbol-core`。
- 点击 `ContextAssembler` 后右侧 symbol 信息框正常打开。
- focus filter 包含 `ContextAssembler` 与 `NewContextAssembler`。
- console error：0。

## 结论

`3002/8082` 预览服务已清理，最新 `main` 构建已部署到 `3000/8080`，并通过 HTTP 与真实浏览器症状级验证。
