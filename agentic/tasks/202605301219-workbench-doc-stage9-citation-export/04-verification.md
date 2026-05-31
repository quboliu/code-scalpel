# 04-verification.md

## 验证范围

本阶段验证 Workbench Doc citation/export 闭环：生成 proposal/revision markdown 时保留脚注引用，trace evidence refs 提供 citation card 字段，前端 evidence 面板展示可点击证据卡，并确保 Stage 1-8 既有能力不回退。

## 静态与单元验证

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 格式化与 doccreation 单测 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation` | 通过。新增测试覆盖 enhanced evidence refs 和 citation footnote 去重。 |
| 前端类型检查 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 通过。 |
| Citation smoke 语法检查 | `node --check scripts/workbench-doc-citation-smoke.mjs` | 通过。 |

## Docker 构建与健康检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| server/frontend 镜像构建与 smoke stack 启动 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server frontend && docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server frontend` | 通过。 |
| API/前端健康检查 | `curl http://127.0.0.1:8280/health` / `curl http://127.0.0.1:3200` | API `200`，前端 `200`。 |

## 完整回归冒烟

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Workbench Doc 基础 API 冒烟 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 bash scripts/doccreation-drafts-smoke.sh` | 通过，`pass=24 fail=0 total=24`。 |
| Workbench Doc 浏览器冒烟 | `WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-smoke.mjs` | 通过。 |
| Space 发布冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-publish-smoke.mjs` | 通过，`pass=21 fail=0 total=21`。 |
| Doc/Draw 冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-draw-smoke.mjs` | 通过，`pass=14 fail=0 total=14`。 |
| Preset 冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-preset-smoke.mjs` | 通过，`pass=12 fail=0 total=12`。 |
| 协作者权限冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-collab-smoke.mjs` | 通过，`pass=11 fail=0 total=11`。 |
| Citation 专项冒烟 | `WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 node scripts/workbench-doc-citation-smoke.mjs` | 通过，`pass=12 fail=0 total=12`。 |

## Citation 专项验证结论

- Proposal markdown 包含 `## 引用与证据`。
- Proposal markdown 包含 `[^wd-1]` 脚注 marker 与 `[^wd-1]:` 脚注定义。
- Trace endpoint 的 `evidence_refs` 至少返回一个 ref，并包含 `citation_id` 与 `title`。
- Auto apply 后的 current revision markdown 仍保留 `[^wd-1]:`，说明 citation 已进入结构化 patch 应用结果。
- 前端类型检查通过，说明 citation card 字段在 Workbench Doc evidence 面板中类型闭合。

## 边界

- Citation 表示系统 provenance，不表示真实联网搜索或外部事实校验。
- 没有 source/template/diagram evidence refs 的 proposal 不会追加 citation section。
- 旧 proposal 没有增强字段时仍通过前端 fallback 展示。
