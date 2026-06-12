# commands.md

- Task ID: `202606121148-profile-card-unification`

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short` | 接手第一步查看未提交改动 | 成功，确认前任未提交改动范围 |
| 2 | `git diff --stat` | 接手第一步查看 diff 总览 | 成功，确认改动集中在 artifact/profile、前端与迁移 |
| 3 | `sed -n ... 01-requirements.md / 03-design.md / ADR 0020` | 阅读完整需求与设计基准 | 成功 |
| 4 | `git diff -- ...` | 分块审阅前任后端、artifact、前端 diff | 成功 |
| 5 | `rg -n "profilecard|profile-card|readme|..." -S .` | 初始残留搜索 | 成功，发现旧 profilecard 生成链仍存在 |
| 6 | `sed -n ... pkg/api/profilecard/* pkg/api/artifact/rerun.go pkg/api/space/* pkg/api/router.go` | 勘察旧链路、rerun、Space 展示与 router 接线 | 成功 |
| 7 | `apply_patch` | 修改 rerun 版本来源为最新成功 code analysis job | 成功 |
| 8 | `apply_patch` | 修改 Space Profile 读取最新 profile 轨产物并透传状态 | 成功 |
| 9 | `apply_patch` | 删除旧 profilecard API 包、旧 agent profile-card lifecycle 与持久化链 | 成功 |
| 10 | `apply_patch` | router 删除旧生成路由/自动订阅，注入 artifact orchestrator | 成功 |
| 11 | `apply_patch` | 删除旧 `project_profile_card` seed skill | 成功 |
| 12 | `apply_patch` | 增加 rerun service 单测与迁移幂等单测 | 成功 |
| 13 | `gofmt -w ...` | 格式化 Go 改动 | 成功 |
| 14 | `GOCACHE=/tmp/go-cache go test ./pkg/api/artifact ./internal/bootstrap ./pkg/api/space ./pkg/artifact ./pkg/agent ./pkg/lexicon` | 相关包测试 | 首次失败：`rerun.go` 未使用 import；修正后通过 |
| 15 | `apply_patch` | 修正未使用 import、补齐测试 jobs DDL 字段 | 成功 |
| 16 | `apply_patch` | 更新 ADR 0020 增补节与产物旧路径测试残留 | 成功 |
| 17 | `GOCACHE=/tmp/go-cache go build ./...` | 全量 Go build 门禁 | 首次失败：router 残留未使用 `uuid` import；修正后通过 |
| 18 | `npm run build`（workdir: `web/app`） | 前端 build 门禁 | 通过；仅既有 ESLint warnings |
| 19 | `rg -n "profilecard|profile-card/regenerate|..." cmd internal pkg web/app/src docs/adr/... -S` | 最终旧链路与产物 readme 残留搜索 | 成功；仅迁移历史值、作者 README/source_readme、非本轨文档模板残留 |
| 20 | `git status --short` / `git diff --stat` / `git diff --name-status` | 最终改动清点 | 成功 |
