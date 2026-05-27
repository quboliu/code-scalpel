# 02-现状：v1.2 W14

详见 W6.1 partial 交付（commit ae3bc6a）+ W6 交付（7c5db8a）。简要：

- `client.go:213-215` server-sent notification silently dropped
- javajdt `time.After(workspaceReadyDelay)` 5s 硬等
- rustanalyzer 无等待
- 真跑 snapshot Java 6 NT / 4 ET（远低于 mock 12/21）

参 [[project-v1-2-engine-swap-sprint]]。
