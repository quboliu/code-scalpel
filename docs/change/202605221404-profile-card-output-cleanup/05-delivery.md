# 交付总结与闭环

## 文档信息

- Task ID: `202605221404-profile-card-output-cleanup`
- 日期: 2026-05-22

## 改了什么

1. 强化 `project_profile_card` 内置 prompt：只允许输出最终 Markdown 正文，禁止对话式前缀、确认语、代码围栏和语言混用。
2. 修复 synthesis 语言控制：`SynthesizeOptions` 增加 `OutputLanguage`，英文任务的 system prompt 明确要求英文输出。
3. 新增 Profile Card 专用后处理：
   - 去除 BOM；
   - 去除包裹全文的 Markdown fence；
   - 删除开头对话式前缀；
   - 校验必须以 Markdown 标题开头；
   - 校验英文版不得明显是中文正文。
4. 新增一次失败重试：第一次输出不达标时，带失败原因重试一次；仍失败则不写入 Space。
5. 保证清洗后的同一份 `report` 同时写入 Space 和 Agent session result。
6. 重新部署 server，并重新生成目标项目 `profile-card.md` / `profile-card.en.md`。

## 改动文件

- `internal/bootstrap/seed_skills.go`
- `pkg/agent/synthesizer.go`
- `pkg/agent/engine.go`
- `pkg/agent/space_profile.go`
- `pkg/agent/synthesizer_test.go`
- `pkg/agent/space_profile_test.go`
- `docs/change/202605221404-profile-card-output-cleanup/*`

## 配置、接口与数据变更

- 无数据库 schema 变更。
- 无公共 API 变更。
- 无环境变量变更。
- 有运行数据更新：目标项目重新生成了 `profile-card.md` 和 `profile-card.en.md` 的 version 3。

## 验收结论

| 验收项 | 结果 |
| --- | --- |
| 禁止“好的，遵照您的指示...”等前缀 | 通过 |
| 英文版不再输出中文正文 | 通过 |
| 提示词与后处理双重保证 | 通过 |
| 不合格结果不落库 | 通过，代码路径已实现校验失败重试和最终失败 |
| Agent session result 与 Space 文件一致 | 通过，清洗发生在两者写入前 |
| agy 评审并采纳合理意见 | 通过 |
| Docker 部署 | 通过 |
| commit/push | 通过，本次闭环文档与代码一并提交推送 |

## 验证证据

- `/usr/local/go/bin/go test ./pkg/agent ./internal/bootstrap` 通过。
- `/usr/local/go/bin/go test ./...` 通过。
- `codescalpel-server` 已通过 Docker 重建并启动。
- `GET /health` 返回 healthy。
- 目标项目 Profile Card 状态为 `ready`，`translation_status=fresh`。
- API 返回：
  - `profile-card.md` version 3，开头为 `# Gin Web Framework 深度画像分析报告`。
  - `profile-card.en.md` version 3，开头为 `# Project Profile: Gin Web Framework`。
  - 两份内容均不包含用户指出的坏前缀。

## 已知限制

英文版中文检测采用保守字符比例启发式，不是完整语言模型判定。它用于阻止明显错误语言落库，不承担翻译质量评估。

## 回滚方案

1. 回滚本次 Git commit。
2. 重新部署 server。
3. 如需恢复目标项目旧内容，可从 `project_space_revisions` 的 version 2 恢复 current revision，但不建议恢复含坏前缀的旧版本。

## 闭环结论

本任务已闭环。生成链路已从“LLM 输出原样落库”改为“提示词约束 + 语言注入 + 后处理清洗 + 标准文档校验 + 失败重试 + 拒绝坏数据落库”。目标项目当前中英文 Profile Card 已重新生成，中文和英文文件均为标准 Markdown 文档，不再包含对话式前缀，英文版已恢复为英文正文。
