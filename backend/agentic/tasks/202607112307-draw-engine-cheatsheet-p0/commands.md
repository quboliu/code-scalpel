# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep/sed/Read（prompts.go、seed_engine_skills.go、seed_skills.go、providers） | 现状取证：双份提示词分叉、seed 启动 upsert 覆盖 prompt、CompletionRequest 无温度字段 | 成功 |
| 2 | python3 行拼接脚本 | 将新版六引擎 cheatsheet（七节模板）替换 prompts.go:147-303 | 成功，905 行 |
| 3 | gofmt -l + go build ./pkg/agent/tools/drawtools/ | 拼接后格式与编译验证 | 通过 |
| 4 | python3 行拼接脚本 | seed_engine_skills.go 删除本地常量（154-879 行），六引擎 Prompt 改引用 EngineCheatsheet | 成功 |
| 5 | Edit ×9 | PromptCommon 加【生成前规划】；agent/generation CompletionRequest 加 Temperature；两 provider 请求级温度覆盖；adapter 透传；三个内层调用点接 generationTemperature=0.2；modify few-shot | 成功 |
| 6 | cat >> seed_engine_skills_test.go | 补 TestEngineSkills_PromptNonEmpty（防引擎名拼错 seed 进空 prompt/弱版退化） | 通过 |
| 7 | go build ./... && go test drawtools/generation/bootstrap | 全仓编译 + 受影响包测试 | 全绿 |
| 8 | make gate | 提交前唯一本地质量门 | 见 04-verification |
| 9 | codex exec（已废弃） | 原计划派 codex 实施另一任务，用户裁决改 Claude 亲自实施；heredoc 与 < /dev/null 同用吞掉 stdin，codex 实际未运行 | 已弃用 |
