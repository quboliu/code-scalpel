# 04 部署与验证

## 文档信息

- Task ID: 202605212329-draw-chat-history-source-warmup
- 需求标题: Draw 左侧对话折叠、历史记录与 Source 冷启动优化
- 日期: 2026-05-21
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 `/draw` 左侧 AI 面板折叠、历史会话、本地 Source 预加载。遵守用户要求：不停止任何服务。由于 `next build` 会污染正在运行的 Next dev `.next` 目录，本次在构建后没有停止已有 dev 服务，而是另起空闲端口 `3006` 做最终审阅验证。

## 2. 构建/编译检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| diff whitespace | `git diff --check` | ✅ 通过 |
| 前端构建 | `npm run build` | ✅ 通过，`/draw` 路由构建成功 |

## 3. 症状级验证

环境：`http://127.0.0.1:3006/draw`，headless Chromium。

| 验收项 | 结果 | 证据 |
| --- | --- | --- |
| 左侧收起按钮有效 | ✅ 通过 | 点击前左栏宽度 `381px`；点击后出现“展开 AI 助手”按钮，rail 宽度 `48px` |
| 历史会话入口可见 | ✅ 通过 | 点击“历史对话”后可见 seeded 会话 `历史测试会话` |
| 历史会话可恢复 | ✅ 通过 | 点击历史项后页面出现用户消息 `请生成一个历史会话测试图` 和助手回复 `这是历史会话回复` |
| Source 冷启动优化 | ✅ 通过 | 空闲期隐藏 Monaco 已存在 `hiddenEditorsBefore: 1`；点击 Source 到可见 Monaco ready 约 `18ms` |
| 不停止任何服务 | ✅ 通过 | 未 kill、stop、restart 任何进程或容器 |

## 4. 验证过程说明

- 首次尝试验证时遇到 puppeteer 路径错误，已修正为 `web/app/node_modules/puppeteer-core/lib/puppeteer/puppeteer-core.js`。
- 一次验证脚本在未登录状态进入 `/draw`，实际停留登录页；后续改为先登录再验证。
- `3004` 和 `3005` 为前序审阅环境，未停止；最终验证使用 `3006`。

## 5. 验证结论

本轮三个用户反馈问题均已完成代码修复并通过构建与症状级验证。当前可通过 `http://192.168.67.3:3006/draw` 审阅最新版本。
