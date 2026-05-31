# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git worktree add -b feat/doc-workbench-obsidian-cursor ../feat-doc-workbench-obsidian-cursor main` | 建 feature worktree | 成功 |
| 2 | Explore subagent ×2 | 摸 /workbench/doc 现状 + 核实 Plate 孤岛 | 成功，产出现状地图 |
| 3 | `codex exec -m gpt-5.5-codex` | 派 codex 出 CM6 方案（首发）| 失败：ChatGPT 账号不支持该模型名 |
| 4 | `grep model ~/.codex/config.toml` | 查 codex 默认模型 | `gpt-5.5` / xhigh |
| 5 | `codex exec --sandbox read-only`（默认模型）| codex 独立出 CM6 live-preview 方案 | 成功，503 行方案 + 完整组件 |
| 6 | general-purpose subagent | 调研 CM6 live-preview 社区现成方案版图 | 成功，结论：自造装饰层 |
| 7 | `npm ci`（worktree）| worktree 装依赖 | 成功 |
| 8 | `npm install @codemirror/* @lezer/markdown @uiw/react-codemirror` | 装 CM6 锁定版本 | 成功；`@codemirror/state` dedup 单实例 |
| 9 | `npx tsc --noEmit`（worktree）| spike 代码 typecheck | exit 0 |
| 10 | `next dev -p 4123` | 起 spike dev server | Ready；/cm6-spike 200 |
| 11 | `node /tmp/cm6-spike-test.js`（puppeteer-core + 系统 chromium）| 真实交互验证 + 截图 | 全断言通过，3 张截图 |
| 12 | `codex exec --sandbox read-only`（review prompt）| codex 复审 spike 实现 | 进行中 |

> 说明：codex 全程 `--sandbox read-only`，未碰文件、未跑 docker（遵守 codex 不碰 live stack 纪律）。验证用 localhost:4123 独立 dev server，不影响线上 192.168.67.3 栈。
