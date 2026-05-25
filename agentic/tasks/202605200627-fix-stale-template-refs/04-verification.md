# 04 部署与验证 — 修复 templates 迁移残留

## 文档信息

- Task ID: 202605200627-fix-stale-template-refs
- 日期: 2026-05-20

## 编译

```bash
go build ./...                       # PASS
docker compose build server          # PASS
```

## 症状级验证

重启 server 后，逐项打真实 HTTP（与需求症状一一对应）：

| 端点 | 修复前 | 修复后 |
| --- | --- | --- |
| `GET /projects/d90cc154.../files/tree` | 500 | **200**（total_files=130, total_dirs=17） |
| `GET /observability/overview` | 500 | **200** |
| `GET /observability/summary` | — | **200** |
| `GET /observability/agent` | — | **200** |

files/tree 200 的前提是先重新上传真实 gin zip（修复被覆盖的 `source.zip`）。

## 残留排查

```bash
grep -rnE 'Preload\("Template' --include='*.go' pkg/ internal/ cmd/
# → 无残留（observability:412 已修）
```

`pkg/agent/tools/generation.go` 的 `Parameters`/`Validate` 已与 `Execute` 对齐。

## 综合验收

| ID | 项 | 状态 |
| --- | --- | --- |
| AC1 | files/tree 200 | ✅ |
| AC2 | observability 三端点 200 | ✅ |
| AC3 | go build + docker build 通过 | ✅ |
| AC4 | 无其它 templates 残留查询 | ✅ |

## 已知限制

- `pkg/agent/tools/generation.go` 的修复对齐了参数契约，但该工具的 agent 端到端
  调用未在本任务内单独冒烟（paper 卡走 `pkg/agent/generation_tools.go` 另一路径，
  此前已验证 success）。建议用户测试 agent 分析卡时留意。
