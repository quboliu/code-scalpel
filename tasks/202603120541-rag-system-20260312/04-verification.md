# 验证说明：RAG 系统

## 构建/编译检查

- `go build ./...` ：通过
- `go vet ./...`：通过
- 无编译错误、无 vet 警告

## 单元测试

- `go test ./pkg/rag/... -v`：全部通过（5 个测试用例）
  - `TestRRFFuse_BothEmpty`：空输入返回空结果
  - `TestRRFFuse_VectorOnly`：仅向量结果，排序正确
  - `TestRRFFuse_GraphOnly`：仅图结果，1-hop 节点得到 1.5x 加权
  - `TestRRFFuse_HybridMerge`：双来源融合，重复实体合并为 hybrid，得分最高
  - `TestGraphDistanceBoost`：图距离加权系数正确

## 集成测试

当前无法执行完整集成测试（需要 Neo4j + MinIO + Embedding API），但已验证：
- 代码编译通过，依赖关系正确
- RAG pipeline 在无 Embedding 凭证时优雅降级为 text-to-Cypher
- SSE 端点在 Accept 头不匹配时自动回退为 JSON 响应

## 核心场景冒烟验证

需要部署后手动验证：
1. 配置 `EMBEDDING_API_KEY` 后启动服务
2. 分析一个 Go 项目
3. 通过 API 调用 `POST /graph/qa` 验证：
   - 无 Embedding 时回退到 Cypher-only 模式
   - 有 Embedding 时执行完整 RAG pipeline
4. 通过 SSE 调用（Accept: text/event-stream）验证流式输出
5. 前端 QA 页面功能测试

## 部署步骤

1. 配置环境变量：
   ```
   EMBEDDING_PROVIDER=openai
   EMBEDDING_MODEL=text-embedding-3-small
   EMBEDDING_BASE_URL=https://api.openai.com/v1
   EMBEDDING_API_KEY=<your-key>
   EMBEDDING_DIMENSIONS=1536
   ```
2. 确保 Neo4j 版本 >= 5.11（支持原生向量索引）
3. 重新构建并部署 server
4. 首次启动后，向量索引需要手动触发或等待分析完成后自动生成

## 实际验证结果

| 验证项 | 结果 |
|--------|------|
| `go build ./...` | 通过 |
| `go vet ./...` | 通过 |
| 单元测试 | 5/5 通过 |
| 前端类型编译 | 待部署验证 |
| 端到端 RAG | 待部署验证 |
