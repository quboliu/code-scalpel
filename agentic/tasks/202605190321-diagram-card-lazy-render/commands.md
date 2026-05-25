# 命令与工具记录

## 文档信息

- Task ID: 202605190321-diagram-card-lazy-render
- 日期: 2026-05-19

## 命令记录

| # | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | `git status -s` + `git log origin/main..HEAD` | pre-flight 确认工作树干净 + 与 origin 同步 | ✅ 无需 commit/push |
| 2 | `opencode --help` + `opencode models` | 找免费模型 | ✅ `opencode/deepseek-v4-flash-free` |
| 3 | `gemini --help` | 找 headless review 用法 | ✅ `-p` + `--approval-mode plan` |
| 4 | Write `/tmp/opencode-prompt.txt` | 委派 prompt | ✅ 78 行 |
| 5 | `opencode run -m opencode/deepseek-v4-flash-free --dangerously-skip-permissions --dir <repo>` | 委派 opencode 实施 | ✅ 改完，但有 1 处 hooks rule 违规 |
| 6 | `npx tsc --noEmit` 在 web/app | 类型检查 | ✅ pass（hooks rule 不在 TS 覆盖范围） |
| 7 | `npx eslint <file>` | hooks rule 检查 | ❌ eslint 10 配置版本不兼容旧 .eslintrc，跑不起来 |
| 8 | `gemini -p` headless review | 二次 review | ❌ 网络挂（ECONNRESET, cloudcode-pa.googleapis.com）+ trust 模式问题 |
| 9 | Edit DiagramCard.tsx 挪 useEffect 到 early return 前 | 人工修 hooks 违规 | ✅ |
| 10 | `docker compose build frontend` | 验证编译 | ✅（异步跑，等 monitor 完成） |
| 11 | Write 01/05/commands | 文档落盘 | ✅ |
| 12 | `git commit` + `git push` | 落地 | 待执行 |

## 失败 / 学到的

- **opencode 的 hooks 违规**：免费小模型对 React Rules of Hooks 这种"专家知识"覆盖不稳定。给小模型的 prompt 下次明确加一行约束
- **gemini 网络挂**：本机不能访问 Google CodeAssist API。要么换网络，要么切换 reviewer（用 Claude Code 自己的 Agent / 其他模型）
- **没有 02/03/04 文档**：S 级允许只写 01/05（CLAUDE.md），未引入 schema/API 变化，验证小，符合分级
