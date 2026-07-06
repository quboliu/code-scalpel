# 04 部署与验证

- **task-id**：202607052145-openapi-contract-foundation

## 后端

| 项 | 结果 |
| --- | --- |
| `api/openapi.yaml` YAML 校验 | 通过（5 paths / 7 schemas） |
| 字段对齐真实端点（User 完全一致 / Project ⊆ real 无缺失） | 一致 |
| openapi-spec-validator（docker 一次性容器） | VALID |
| ci.yml openapi-lint job | 定义就位（workflow 禁用中，接入即生效） |

## 前端

| 项 | 结果 |
| --- | --- |
| openapi-typescript 7.13 devDep + `gen:api` script + lockfile | 装妥（+1456 包） |
| `npm run gen:api` 生成 `src/lib/api-types.gen.ts` | 成功 |
| api.ts User/AuthResponse 改生成别名 | 完成（Project 留手写 + 迁移注释） |
| `npm run typecheck`（tsc --noEmit） | 绿——生成别名与所有调用点兼容 |
| `npm run build` | 绿 |
| 契约漂移门自检（重生成后 git diff 空） | 通过（生成物稳定） |
| ci.yml OpenAPI drift gate step（gen:api + git diff --exit-code） | 就位 |

## 证据驱动纪律

spec schema 全部对齐 curl 采集的真实响应形状，非凭空撰写；漂移门自检证明生成物确定性稳定（可作 CI 断言）。
