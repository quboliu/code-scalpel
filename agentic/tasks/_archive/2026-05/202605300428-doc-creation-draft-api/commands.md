# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，得到 `202605300428` |
| 2 | `sed -n ... pkg/api/doccreation/handler.go web/app/src/lib/api.ts` | 阅读当前 doccreation 路由和前端 API helper | 成功 |
| 3 | `rg -n "docCreation\\.(listDocuments|createDocument|getDocument|updateDocument|listRevisions|listProposals)|/doc-creation/documents" ...` | 查找旧 documents API 调用点 | 成功 |
| 4 | `mkdir -p agentic/tasks/202605300428-doc-creation-draft-api` | 创建任务目录 | 成功 |
| 5 | `apply_patch` | 新增需求、现状、设计、验证、交付和命令记录 | 成功 |
| 6 | `apply_patch` | 在 handler 注册 `drafts` 主路由与 `documents` 兼容 alias | 成功 |
| 7 | `apply_patch` | 在 `api.ts` 新增 `DocCreationDraftsResponse` 与 drafts helper，保留老 helper | 成功 |
| 8 | `apply_patch` | 在 `workbench/doc/page.tsx` 切到 drafts helper 并兼容旧列表键 | 成功 |
| 9 | `npx -y tsc --noEmit` | 检查前端类型 | 失败，既存测试文件类型不匹配（与本任务改动无关） |
| 10 | `npm -C web/app run -s lint` | 尝试执行前端 lint | 进入 ESLint 初始化交互流程，未完成检查 |
| 11 | `go test ./pkg/api/doccreation` | 执行后端 doccreation 单测（PATH 中 `go`） | 失败：当前 shell 中 `go` 未在 PATH |
| 12 | `git diff --check` | 校验补丁空白/格式 | 通过 |
| 13 | `apply_patch` | 在 `api.ts` 为 `DocCreationDraftsResponse` 增加 `documents?` 兼容字段 | 成功 |
| 14 | `apply_patch` | 在 `workbench/doc/page.tsx` 使用 `useMemo` 落地草稿列表兼容读取并消除隐式 any | 成功 |
| 15 | `npx -y tsc --noEmit` | 复跑类型检查 | 通过：仅剩既存 `services-i18n.test.tsx` 的 2 条类型报错 |
| 16 | `gofmt -w pkg/api/doccreation/handler.go` | 格式化后端文件（PATH 中 `gofmt`） | 失败：当前 shell 中 `gofmt` 未在 PATH |
| 17 | `npx -y tsc --noEmit src/app/'(dashboard)'/workbench/doc/page.tsx` | 尝试单文件类型检查 | 失败：缺少 Next/TSX 项目上下文配置，产生大量非目标错误 |
| 18 | `npx -y tsc --project tsconfig.json --noEmit` | 使用 tsconfig 重新跑全量类型检查 | 失败：`src/__tests__/tasks/services-i18n.test.tsx` 的既存类型问题 |
| 19 | `apply_patch` | 补齐测试 fixture 的类型字段（`generation.summary` 与 `status` 字面量） | 成功 |
| 20 | `npx -y tsc --project tsconfig.json --noEmit` | 全量类型检查（fixture 修复后） | 通过 |
| 21 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 跑后端 doccreation 单测 | 通过 |
| 22 | `/usr/local/go/bin/gofmt -w pkg/api/doccreation/handler.go` | 格式化后端文件 | 成功 |
| 23 | `/usr/local/go/bin/go test ./pkg/api/doccreation` | 复跑后端 doccreation 单测 | 通过 |
| 24 | `curl -sS -w 'HTTP:%{http_code}\\n' -o /tmp/curl-8080-root.txt http://localhost:8080/api/v1/doc-creation/drafts && cat /tmp/curl-8080-root.txt` | 直接探测 8080 下 `/api/v1/doc-creation/drafts` 路由 | 返回 404 page not found |
| 25 | `curl -sS -w 'HTTP:%{http_code}\\n' -o /tmp/curl-8090-health.txt http://localhost:8090/health && cat /tmp/curl-8090-health.txt` | 探测 8090 健康检查能力，确认服务运行状态 | 返回 200 |
| 26 | `DOC_CREATION_SKIP_AUTH=1 bash scripts/doccreation-drafts-smoke.sh` | 执行 `/doc-creation/drafts` 与 `/doc-creation/documents` 冒烟（默认 8080） | 未通过：当前基址下全部返回 404 |
| 27 | `cd web/app && npx -y tsc --project tsconfig.json --noEmit` | 复核全量前端类型检查（工程根目录） | 通过 |
| 28 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d --build server frontend` | 启动独立服务栈（隔离端口与卷，不与主栈混用） | 成功 |
| 29 | `curl -sS -o /tmp/drawv3-8280-health.txt -w '%{http_code}' http://127.0.0.1:8280/health` | 检查独立实例健康 | 成功，返回 200；首次出现连接重置后稳定到健康态 |
| 30 | `curl -I -o /tmp/drawv3-3200-workbench.txt -sS -w '%{http_code}' http://127.0.0.1:3200/workbench/doc && cat /tmp/drawv3-3200-workbench.txt` | 验证前端独立实例可达 | 成功，返回 200 |
| 31 | `DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 bash scripts/doccreation-drafts-smoke.sh` | 在独立服务上复跑 draft API 冒烟 | 成功，5/5 通过 |
| 32 | `docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml down` | 释放独立服务栈，避免与长期环境混用 | 成功 |
