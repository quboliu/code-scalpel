# 命令与工具记录

Task ID: 202605311117-doc-template-relation

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree add -b feat/doc-template-relation ../feat/doc-template-relation main` | 在仓库父目录建 feature worktree | 成功 |
| 2 | Explore 子代理 | 摸清文章↔模板关系实现（模型/API/seed/前端） | 成功，产出现状报告 |
| 3 | 读码：document.go / doc_creation.go / skill.go / seed_skills.go / DocSideModules.tsx / 各 page.tsx | 现状勘察 | 成功 |
| 4 | `which codex && codex --version` | 确认 codex CLI | codex-cli 0.135.0 |
| 5 | `codex exec -c approval_policy=never -c sandbox_mode=read-only "<brief>" < /dev/null`（后台） | 派 codex（gpt-5.5 xhigh）讨论议题 A schema + 议题 B 蒸馏 UX | 成功，exit 0，结论已 review 并并入设计 |
| 6 | `grep service_tier ~/.codex/config.toml` | 确认 codex fast 模式 | service_tier=fast（已全局） |
| 7 | 写 CONTEXT.md / ADR 0009 / 01 / 02 / 03 / 本文件 | 落盘设计交付 | 完成 |

> 实施阶段（S-1..S-9）的构建/测试/部署命令在 04-verification.md 与后续 commit 中续记。

## diagnose：模板视图「浏览文档」只看到 1 个未命名文档（task 202605311117）

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| D1 | `grep listSourceDocuments ParadigmWorkspace.tsx / api.ts` | 确认前端源码托盘已用 source-documents | 已用，源码无误 |
| D2 | `docker exec doctmpl-frontend grep -rl source-documents /app/.next` | 确认部署 bundle 含新端点 | doc-collections 页 chunk 含，部署是新的 |
| D3 | `curl :8480/api/v1/doc-creation/source-documents` | 直连隔离后端验证端点 | 200，total 11，全部真实文章（误导：浏览器不走 :8480） |
| D4 | puppeteer-core 注入 token + 抓 network（/tmp/diag-tray/probe.mjs） | 症状层验证：浏览器真实路径 | **关键发现**：app 的 me() 打到 `:8080/api/v1/auth/me`（main 栈），非 :8480 |
| D5 | `grep ARG NEXT_PUBLIC_API_URL web/app/Dockerfile` + 看 doctmpl compose 无 build 段 | 定位根因 | Dockerfile ARG 默认 localhost:8080；compose 只在 runtime environment 设 8480（对 build-time inline 无效） |
| D6 | `curl :8080 /doc-creation/{source-documents,documents}` | 确认 main 栈数据 | source-documents 404；documents 返 1 条 `未命名文档`——正是用户看到的症状 |
| D7 | `docker build --build-arg NEXT_PUBLIC_API_URL=http://192.168.67.3:8480/api/v1 -t code-scalpel:doctmpl ... web/app` | 修复：把正确 API base 烤进镜像 | 成功；`docker exec grep 192.168.67.3:8480 /app/.next/static` 确认 baked |
| D8 | `docker compose -p doctmpl-verify up -d --no-deps --force-recreate frontend` | 重建容器 | 成功 |
| D9 | puppeteer 复验（/tmp/diag-tray/prove.mjs） | 症状层确认修复 | 浏览器 :3400→:8480 source-documents 200 total 11，全部真实文章；页面落 doc-collections 显示 All 10，不再跳 login |

**根因**：隔离栈 frontend 镜像未把 `NEXT_PUBLIC_API_URL` 作为 build arg 传入 → baked localhost:8080 → `resolveApiBase()` 只改写 host 不改端口 → 浏览器实际打 main 栈 :8080。**之前只 curl :8480 验证 = 白验证**（违反"代码能跑替代症状级验证"纪律）。修复：compose 加 `build.args` + 重建镜像。已记入 memory `deploy_isolated_frontend_next_public_buildarg`。

## S-12R 范式 Markdown 工作台实施 + 验证

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| S12-1 | `codex exec -c approval_policy=never -c sandbox_mode=workspace-write "$(cat .codex-s12-brief.md)" < /dev/null`（后台） | 派 codex（fast+gpt-5.5 xhigh）实施范式 markdown 工作台（删表单、复用 DocCanvas、distill 产 markdown） | 成功；go build/vet/test + pnpm build 全过；8 文件改动，ParadigmWorkspace 1466→精简 |
| S12-2 | 组长 review distill.go/paradigm.go/agent_runner.go/ParadigmWorkspace.tsx | 把关 codex 产出 | 契约/落库/注入/前端复用均正确 |
| S12-3 | `docker build server:doctmpl` + `docker build frontend:doctmpl --build-arg NEXT_PUBLIC_API_URL=...:8480/api/v1` + compose recreate | 重建隔离栈 | 成功 |
| S12-4 | `curl :8480/doc-creation/paradigm-turn -d '{...,"mode":"auto"}'` | 真 DeepSeek 验后端 markdown 契约 | agent 自选 6 篇，candidate_markdown 2612 字固定 schema 齐全，三铁律保持 |
| S12-5 | `node /tmp/diag-tray/e2e.mjs`（puppeteer headless） | 前端端到端 UI 验证 + 截图 | 画廊→工作台(DocCanvas markdown)→@托盘 11 真实文章；已保存徽章；无表单。全过 |
| S14-1 | `go build ./...` + `go vet ./pkg/api/doccreation/...`（组长亲自实施 S-14R） | 文档 AI 摘要后端：新建 summary.go + 接 CreateDocument/UpdateDocument/GetDocument 三触发 + source-documents 补 updated_at/summary 优先 | BUILD_EXIT=0 VET_EXIT=0 |
| S14-2 | `go test ./pkg/api/doccreation/ -count=1`（含新 summary_test.go 4 测试） | 验红线：哈希门控 / attachments 保键 / 损坏输入 / 降级 | ok，全 PASS |
| S15-1 | `codex exec --sandbox workspace-write -C "$PWD" "...读 .codex-s15-brief.md..." < /dev/null`（后台 b4s5gd94c） | 派 codex 实施前端选源居中模态（S-15R），组长加强 review | 运行中 |
