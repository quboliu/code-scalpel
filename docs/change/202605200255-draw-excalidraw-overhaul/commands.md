# 命令与工具记录

## 文档信息

- Task ID: 202605200255-draw-excalidraw-overhaul
- 日期: 2026-05-20

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls -la /tmp/smart-excalidraw-ref/ && ls lib/` | 列出参考仓库结构 | 成功，确认 lib 下有 optimizeArrows.js / json-repair.js / prompts.js |
| 2 | `find /tmp/smart-excalidraw-ref -name 'optimizeArrows*' ...` | 定位参考仓库关键文件 | 找到 3 个目标文件 |
| 3 | Read `optimizeArrows.js` / `json-repair.js` | 研读箭头优化与 JSON 容错算法 | 完成，理解算法 |
| 4 | Read `prompts.js`；`grep fixUnescapedQuotes` | 研读 SYSTEM_PROMPT / CHART_VISUAL_SPECS / 后处理 | 完成 |
| 5 | `grep -rn 'MIT' README.md` | 确认参考仓库 LICENSE | MIT 协议，确认可借鉴改写 |
| 6 | Read 本项目 prompts.go / excalidraw-serde.ts / prompts.ts / service.go / generate_source.go / excalidraw.ts / types.ts / ExcalidrawCanvas.tsx | 现状分析 | 完成 |
| 7 | `grep -rn 'deserializeExcalidraw\|toExcalidrawSkeleton'` | 查找 serde 函数调用方 | 找到 validate / export / ExcalidrawCanvas 三处调用 |
| 8 | `ls engines/`；`grep test` | 列出 engines 目录与测试文件 | 完成 |
| 9 | Edit prompts.go（重写 cheatExcalidraw + 新增 ExcalidrawChartSpec） | 后端改动 | 成功 |
| 10 | Edit service.go / generate_source.go | excalidraw 分支追加视觉规范 | 成功 |
| 11 | `gofmt -l ...` | Go 格式检查 | 首次发现 prompts.go 未格式化 |
| 12 | `gofmt -w pkg/agent/tools/drawtools/prompts.go` | 格式化 prompts.go | 成功 |
| 13 | `go build ./...` | 后端编译检查 | 通过 |
| 14 | `go test ./pkg/agent/tools/drawtools/... ./pkg/api/drawchat/...` | 后端单元测试 | drawtools 通过；drawchat 无测试文件 |
| 15 | Write excalidraw-arrows.ts | 新建箭头优化算法（TS 重写） | 成功 |
| 16 | Write excalidraw-json.ts | 新建 JSON 容错算法（TS 重写） | 成功 |
| 17 | Edit excalidraw-serde.ts | 接入容错解析 + 箭头优化；新增 parseExcalidrawStrict | 成功 |
| 18 | Edit excalidraw.ts | validate / export 改用严格解析 | 成功 |
| 19 | Edit prompts.ts | EXCALIDRAW pack systemPrompt + supportedDiagramTypes 升级 | 成功 |
| 20 | Edit ExcalidrawCanvas.tsx | 删去 deserialize 返回 null 的死分支 | 成功 |
| 21 | `node --version`；`ls node_modules/.bin/tsc` | 检查本机 node/tsc 可用性 | node 22 可用；tsc 缺失（仅 Docker 内有） |
| 22 | `node /tmp/test-arrows.mjs` | 自测箭头几何算法（初版） | 通过，验证 02-current-state 已知问题用例被纠正 |
| 23 | `node /tmp/test-json.mjs` | 自测 JSON 容错算法（初版） | 7/9，发现内部尾逗号 + 漏大括号两处缺陷 |
| 24 | Edit excalidraw-json.ts | 修正 hasColonBeforeCommaOrBracket → findClosingQuote；新增 stripTrailingCommas；删除冗余 trimTrailingComma | 成功 |
| 25 | `node /tmp/test-json2.mjs` | 重新自测 JSON 容错算法 | 11/11 全部通过 |
| 26 | `node /tmp/test-arrows2.mjs` | 完整自测 optimizeArrowGeometry（含 width=0 兜底 / 降级） | 6/6 全部通过 |
| 27 | `docker compose build server frontend` | 前后端镜像构建（含前端 TS 编译/lint） | 通过，两镜像均构建成功 |
| 28 | `docker compose up -d --force-recreate server frontend` | 重启容器 | 通过 |
| 29 | `curl /api/v1/health` / `/healthz` / `/health` | 探测 server 健康路由 | `/health` 返回 200 |
| 30 | `curl POST /api/v1/auth/login` | 登录取 token | 成功，token 长度 327 |
| 31 | `curl -N POST /api/v1/draw-agent/chat`（excalidraw + 流程图） | 复现 excalidraw 对话取证 | 首两次 LLM provider 返回 EOF（网络抖动），第 3 次成功拿到 source.final |
| 32 | `python3` 解析 source.final | 分析元素质量（形状/箭头/label/绑定） | 12 元素，箭头不再硬塞 width/height，5/6 双绑定 |
| 33 | `python3` 模拟 optimizeArrowGeometry | 用真实数据验证箭头优化效果 | 6/6 箭头优化后几何合理，无退化 |
| 34 | `go run /tmp/chartspec_check.go` | 验证 ExcalidrawChartSpec 归一化与查表 | 中英文名/同义词归一正确，未知类型返回空串 |
| 35 | `rm /tmp/test-*.mjs` 等 | 清理临时自测文件 | 成功 |
| 36 | `git status --short` | 确认工作区改动范围 | 7 改 + 2 新增 + docs 目录，全部在计划范围内 |

## 工具记录

- `gofmt` —— Go 代码格式化（序号 11、12）。
- `go build` / `go test` / `go run` —— 后端编译、测试、临时验证（序号 13、14、34）。
- `docker compose` —— 镜像构建与容器重启（序号 27、28）。
- `node` —— 算法纯函数自测（序号 22、23、25、26）。
- `python3` —— SSE 取证数据解析与箭头优化效果模拟（序号 32、33）。
- `curl` —— 健康探测、登录、excalidraw 对话复现（序号 29、30、31）。

## 失败命令说明

- 序号 23 自测发现参考仓库 JSON 容错算法的两处缺陷（内部尾逗号、漏大括号
  识别失败），已在序号 24 修正，序号 25 复测全部通过 —— 属预期内的算法打磨。
- 序号 31 前两次 `curl draw-agent/chat` 失败，原因为 LLM provider
  api.deepseek.com 返回 socket `EOF`，属基础设施网络抖动、非代码缺陷；
  重试第 3 次成功。
