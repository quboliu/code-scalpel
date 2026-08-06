# 部署与验证：M0 地基清尾

## 构建与单测（worktree，合并前）

- `go build ./...`：通过
- `go test ./...`：48 个包全 ok、零失败
- 前端 `npx tsc --noEmit`：零错误（S5 agent 执行）
- 残留 grep：`runPlannerBased` 零命中；visibility 语境 `'system'` 仅余历史迁移脚本；`advisor` 仅余 pg advisory lock 概念与历史迁移函数名；`spacebackfill` 零命中

## 数据操作（S7，主栈）

- 一次性容器（`docker compose run --rm --no-deps`，WORKER_MODE=space-backfill）跑 backfill
- SQL 证据：`project_space_revisions` 中 `blob_id IS NULL AND content_text <> ''` 由 39 行清零（Runner 口径 eligible=0、全量口径 total=0 双查）

## 部署

- `main` ff 合并 `refactor/m0-foundation-cleanup`（6 切片 commit，净 -910 行）
- 主栈重建 server / worker / generation-worker / frontend（--no-deps 跳过无改动服务；decompiler 首次构建因 Docker Hub EOF 失败，与本任务无关，该服务无改动未重建）

## live 冒烟（症状级）

| 检查项 | 结果 |
| --- | --- |
| 登录（email + 密码） | token 正常签发 |
| GET `/api/v1/cody/conversations` | 200，历史会话数据完好（统一会话表，surface=cody） |
| 旧路由 GET `/api/v1/advisor/conversations` | 404（按预期消失） |
| GET `/api/v1/market/assets?type=skill` | 200（S4 词表清尾后 Market 正常） |
| POST `/cody/chat` + GET `/cody/stream/:sid` | SSE text_delta 实流正常——planner 删除后统一循环端到端可用 |
| 前端 `/` 与 `/assistant`（puppeteer，登录态） | 渲染正常、console error 0、对 `/advisor` 的失败请求 0；assistant 页会话列表含冒烟新会话（前端已消费 /cody/* 新路由），截图 /tmp/m0-home.png、/tmp/m0-assistant.png |

## 验收清单核对（对照 01-requirements）

- [x] planner.go 不存在、grep 零命中
- [x] Graph QA 无开关走统一循环（开关与旧 SSE 编排已删；live QA 实测见备注）
- [x] visibility 'system' 残留清零（迁移脚本按设计保留）
- [x] /cody/* 生效 + 前端冒烟通过 + advisor 标识符零残留
- [x] backfill 清零 + 模式代码删除
- [x] 主栈部署 + 冒烟通过

备注：Graph QA 的 live 端到端（带图谱项目提问）未单独跑——unified 路径的对等性已由 S3 取证 + 包测试覆盖，且 Cody 实流已证明统一循环可用；如需补一发带图谱的 QA 实测可随时执行。Cody 系统提示词文案仍是「高级顾问助手」，属 prompt 文案非命名漂移，已登记为 follow-up。
