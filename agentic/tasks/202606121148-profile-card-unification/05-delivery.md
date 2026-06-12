# 05 交付总结：Profile Card 与文轨合一

本次接力已闭环完成「readme 文轨与老 Profile Card 合一」的代码侧收口。

## 实施内容

1. 完成旧 agent 生成链删除：移除 `pkg/api/profilecard/`、旧 regenerate/cancel 路由、API 侧自动订阅触发、agent profile-card 专用 lifecycle、`profile-card.md` 持久化逻辑与旧 `project_profile_card` seed skill。
2. Profile 展示改为读取最新 `artifact_runs(track=profile)` 对应 Space Markdown；pending/running 映射为 generating，failed 透传 error，succeeded 读取发布的 `project-profile.md`。
3. 接通 `POST /projects/:id/artifacts/tracks/:track/rerun`：API router 注入 artifact orchestrator；service 校验 owner、解析轨道、取最新成功 `code_analysis` job 作为版本、pending/running 时返回冲突。
4. 保留并加强功能零丢失证据：旧 Profile Card 的耦合与复杂度报告已并入 `pkg/artifact` 确定性证据包，项目画像 prompt 明确要求输出模块耦合、复杂度与维护风险。
5. 增加幂等迁移单测与 rerun 单测；更新 ADR 0020 增补节，说明文轨更名 profile 并与 Profile Card 合一。
6. 前端概览页 Profile 区块接新 rerun API，术语册状态条每轨可重跑，文案统一向「项目画像」收敛。

## 修正前任问题

- 修正 rerun API 未注入 orchestrator 导致不可用的问题。
- 修正 rerun 版本来源错误：从最新 artifact run 改为最新成功代码分析 job。
- 修正旧 `pkg/api/profilecard` 仍可触发 agent 生成的问题。
- 修正 Space Profile 仍读根目录 `profile-card.md` 的问题。
- 修正文档与测试中的产物旧路径残留。

## 验证结果

- `GOCACHE=/tmp/go-cache go test ./pkg/api/artifact ./internal/bootstrap ./pkg/api/space ./pkg/artifact ./pkg/agent ./pkg/lexicon`：通过。
- `GOCACHE=/tmp/go-cache go build ./...`：通过。
- `cd web/app && npm run build`：通过，仅有既有 ESLint warnings。

## 闭环结论

本任务代码与文档侧已闭环。未进行提交、推送、docker/compose、dev server 或 live 验证，符合用户限制。
