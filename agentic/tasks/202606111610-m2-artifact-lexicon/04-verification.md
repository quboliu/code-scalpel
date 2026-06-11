# 验证记录：M2 P1 后端核心

## 构建与测试

- `GOCACHE=/tmp/cs-gocache go build ./...`：通过。
- `GOCACHE=/tmp/cs-gocache go test ./...`：通过。
- 新增定向测试：`pkg/artifact` 覆盖 Dispatch 幂等、轨间失败隔离、enrichment 批量 embedding 写回；`pkg/lexicon` 覆盖候选抽取确定性、LLM 归一响应解析、稳定键 upsert 差量合并。

## 自查

- `rg -n "t\\.Skip|Skip\\(" pkg/artifact pkg/lexicon`：无命中，未用 skip 糊弄测试。
- Neo4j 依赖测试均走接口 fake，未连接真实 Neo4j。
- 未执行 git / docker 命令。

## 已知验证边界

本趟未做 live 分析端到端冒烟，因为用户明确要求 P1 后端核心并禁止 docker；真实四轨产物可访问、Space 导出、API 与前端入口属于 P2/S4-S6 验收。
