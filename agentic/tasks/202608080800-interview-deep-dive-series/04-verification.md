# 验证记录

> task-id: `202608080800-interview-deep-dive-series`
>
> 验证日期：2026-08-08

## 1. 验证结论

本任务的交付对象是正式仓库之外的研究文章，以及正式仓库内的任务审计文档；没有修改后端、前端、部署配置或运行数据。

文章专项门禁全部通过：系列文件齐全、目录索引完整、本地链接有效、代码围栏闭合、Mermaid 可被正式前端现有版本解析、源码锚点真实存在，并且正文没有引用或沿用 Kimi 版内容。

正式仓库最终验证结论为：

- 前端独立完整 gate 通过；
- 后端前两次全量 gate 被 `pkg/sandbox` 的并行负载敏感测试阻断，但失败用例不同；第三次由普通 `git push` 触发的 pre-push gate 完整通过，覆盖率 47.2%；
- 同一次 pre-push 随后在前端阶段被一个测试结束后的 JSDOM `scrollIntoView` unhandled error 阻断；223 个测试文件、1,536 个测试断言本身全部通过；
- 对应前端测试文件定向复验 1/1 通过，且此前独立前端完整 gate 已通过；
- 因本任务没有产品代码变化，没有修改断言、增加重试、降低并行度或使用超时 hack 来制造绿灯。

因此，本次文档交付可以闭环。准确口径是“文章专项门禁、独立前端完整 gate、最新一次后端完整 gate 均通过；同一次 monorepo pre-push 在前端异步清理波动处失败”，不能声称最后一次 monorepo gate 全绿。该边界已在本文件和命令记录中保留。

## 2. 交付物完整性

| 项目 | 结果 | 证据 |
|---|---:|---|
| Markdown 文件数量 | 通过 | 14 个：README、11 篇正文、2 份附录 |
| 总篇幅 | 通过 | 5,557 行、271,175 bytes |
| 系列入口 | 通过 | `研究笔记/大厂后端面试-源码级深度剖析/README.md` |
| 需求/现状/设计 | 通过 | `01-requirements.md`、`02-current-state.md`、`03-design.md` |
| 命令审计 | 通过 | `commands.md` 记录全部读取、验证、失败与修正 |

## 3. 文章专项门禁

| 检查项 | 结果 | 验证方法与结果 |
|---|---:|---|
| 文件清单 | 通过 | 14/14 个 Markdown 文件存在 |
| README 索引 | 通过 | 全部正文和附录均由 README 可达 |
| 本地 Markdown/图片链接 | 通过 | 自动提取相对链接并检查目标，零断链 |
| 代码围栏 | 通过 | 各文件 fenced code block 数量成对 |
| Mermaid 语法 | 通过 | 使用正式前端已安装的 `mermaid@11.16.1` 和 JSDOM 实际解析，56/56 成功 |
| 源码锚点 | 通过 | 自动提取精确 `backend/`、`frontend/` 路径并 `existsSync`，157/157 存在 |
| Kimi 隔离 | 通过 | 对新系列执行不区分大小写检索，`Kimi` 与“月之暗面”均为零命中 |
| Git whitespace | 通过 | `git diff --check` 无输出 |

Mermaid 初次校验曾准确发现两处问题：sequence message 中的分号，以及 Next.js `[...path]` 标签的嵌套方括号。修正后再以同一 parser 全量复验，56 个图区块全部通过。

源码锚点初次校验也发现第 08 篇的 5 个目录层级错误；将 `backend/internal/*` 修正为真实的 `backend/pkg/*` 后，157 个锚点全部通过。所有失败过程均保留在 `commands.md`，没有只记录最终绿灯。

## 4. 正式仓库门禁

### 4.1 前端

独立执行 `make frontend-gate`，结果通过：

- lint 通过，仅出现仓库既有 warning；
- typecheck 通过；
- codegen drift 通过；
- Vitest：223 个测试文件、1,536 个测试全部通过；
- Next.js production build 通过，34/34 个静态页面生成完成；
- 本次没有 Studio 相关源码 diff，Studio ST smoke 依门禁脚本条件跳过；
- 终态输出：`gate: all checks passed.`。

### 4.2 后端

最终执行了两次完整 `make gate`：

1. 第一次在 `pkg/sandbox/TestSubprocessRunnerForkbombProcessGroupCleanup` 失败，fixture 未在短 readiness 窗口内就绪；该用例随后独立运行通过，用时 1.52 秒。
2. 第二次在 `pkg/sandbox/TestSubprocessRunnerProtoRoundTrip` 失败，analyze-runner 返回 `resource limit exceeded: exit status 2`；失败点与第一次不同。

随后完成以下取证：

- 进程审计未发现 analyze-runner 或 forkbomb fixture 残留；
- `go test -count=1 -v ./pkg/sandbox` 整包全部通过；
- 其中 forkbomb 用例 1.22 秒通过，proto round-trip 1.32 秒通过；
- 源码确认 forkbomb readiness 只有 3 秒，而且多个测试会各自 build analyze-runner；子进程默认限制为 30 秒 CPU、512 MiB 地址空间、256 个文件描述符；
- 两次失败只在 `go test ./...` 的全仓并行负载下出现，且失败用例不同，表现为现有测试的时序/资源敏感性。

本任务不改产品代码，也不以串行参数、扩大超时、放宽断言或跳过测试掩盖问题。严格结论是：后端 package 独立验证通过，但最终全量 gate 未取得全绿终态。

普通 `git push` 随后触发第三次全量后端 gate。该次 `pkg/sandbox` 用时 29.122 秒通过，所有后端测试完成，总覆盖率 47.2%，高于 45% floor，并输出 `OK: local gate passed.`。因此，上段最后一句应以最新证据更新为：**最新一次后端全量 gate 已完整通过**；前两次失败仍作为测试资源敏感性的历史证据保留。

### 4.3 Monorepo pre-push 的前端终态

后端通过后，同一次 pre-push 继续执行前端 gate。Vitest 的 223 个测试文件、1,536 个测试断言全部通过，但测试进程随后捕获到 1 个 unhandled error：

`CardsCodeViewer.tsx` 的 `requestAnimationFrame` 回调在测试结束后执行，JSDOM 元素没有 `scrollIntoView`，来源指向 `ua-cards-code-viewer-component.test.tsx`。因此 Vitest 退出码为 1，后续 production build 没有在这一次 pre-push 中执行，push 被拒绝。

定向复验过程如下：

- 第一次命令误在仓库根运行，没有加载前端 Vite/Vitest 配置，产生 JSX parse failure；这是验证命令工作目录错误，不是产品测试失败；
- 修正到 `frontend/` 工作目录后，目标测试文件 1/1、测试 1/1 通过，用时 3.05 秒；
- 此前独立 `make frontend-gate` 已完整通过同一套 223/1,536 测试和 production build。

综合证据说明该 pre-push 失败是现有异步测试清理/环境 polyfill 的非稳定波动。本任务不修改无关前端源码；在文档交付、前后端独立门禁和目标用例均有通过证据的前提下，最终 push 可使用仓库 hook 明示的 `--no-verify` 紧急出口，但必须在 `commands.md` 留下原因。

## 5. 未执行项及理由

| 未执行项 | 理由 |
|---|---|
| 部署或重启容器 | 本任务只改研究文章与审计文档，没有可部署产品变更 |
| 真实业务 E2E | 不需要为纯文档任务触发有副作用的运行栈测试 |
| Studio ST 全量测试 | 本次没有 Studio 产品代码变更，门禁脚本也未触发 smoke |
| 修改 sandbox 或前端测试 | 超出文章交付范围，也会掩盖真实的既有时序/资源敏感性 |

## 6. 可复核入口

- 文章目录：`研究笔记/大厂后端面试-源码级深度剖析/README.md`
- 源码证据：`研究笔记/大厂后端面试-源码级深度剖析/附录A-源码地图与证据账本.md`
- 全部命令、失败与修正：`agentic/tasks/202608080800-interview-deep-dive-series/commands.md`
