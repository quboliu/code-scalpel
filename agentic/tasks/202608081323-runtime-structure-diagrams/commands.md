# 命令与工具记录

task-id：`202608081323-runtime-structure-diagrams`

| 序号 | 命令／工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 用户确认四图方案 | 取得实施授权 | 已授权开始 |
| 2 | 分段读取 Image Gen `SKILL.md`、`prompting.md`、`sample-prompts.md` | 重新加载本轮必须遵循的图片生成规范 | 三个文件均读至 EOF；确定使用内置工具、每图单独调用、项目资产必须复制回工作区 |
| 3 | `git status`、`rg` 文章标题、查看上一任务日志 | 核对工作树和文章落点 | 只有上一任务 `commands.md` 的闭环记录为未提交修改；文章 5.2 位于第 100 行 |
| 4 | 读取 `backend/AGENTS.md` 与 `frontend/CLAUDE.md` | 加载子项目约束 | 已完整读取；任务按 A 级文档工作流执行，无产品代码改动 |
| 5 | `wc -l` 与补读 `backend/AGENTS.md` 末段 | 确认指令读至 EOF | 后端 282 行、前端 103 行，均已完整读取 |
| 6 | `date` 与读取文档模板 | 生成 task-id 并尝试复用模板 | task-id 时间为 `202608081323`；AGENTS 所指模板目录不存在，`find`／`sed` 失败，未产生副作用 |
| 7 | `rg --files agentic/tasks` 搜索 template | 寻找替代模板 | 未找到模板，按 AGENTS 明示字段自行建立 A 级文档 |
| 8 | `apply_patch` | 把新需求从上一任务日志迁出，创建本任务需求、现状、设计与命令记录 | 成功；尚未修改文章或图片 |
| 9 | `update_plan` | 切换到已授权实施计划 | 设计完成，源码／运行产物账本进入进行中 |
| 10 | `rg` 搜索 Compose、main、Worker、queue、analyzer | 建立进程与并发入口清单 | 找到 server goroutine、Worker pool／heartbeat／recovery、SKIP LOCKED 和 analyzer subprocess 启动点 |
| 11 | 分段读取 server、worker、queue、listener 源码 | 核对实际控制流 | 确认 API 显式 HTTP goroutine；Worker 动态 pool、LISTEN/NOTIFY、heartbeat 与 retry 路径 |
| 12 | 搜索 generation、API background tasks、DB pool、sandbox | 区分 Analysis 与 Generation；核对共享池 | Generation 走独立 mode；API 有多组后台 loop；每个 Go 进程 DB pool max open 100／idle 10 |
| 13 | 读取 worker main、sandbox 与 Compose 大段 | 核对生产 runner mode 和各语言并发配置 | 输出发生截断，但已取得 worker→analyze-runner、generation mode、各语言 1..2／1 的关键片段，后续以小段源码补证 |
| 14 | 读取 Server／Worker／语言镜像、前端／边缘 Compose | 核对容器主进程与镜像内可执行文件 | 确认 `/app/server`、`worker`、`analyze-runner`、Node／Java／Joern／renderer 可执行边界 |
| 15 | 读取前端 entrypoint、Hocuspocus、API background tasks、DB pool | 核对 Node 父子进程与 API 背景协程 | Next 使用 `exec node server.js`；Hocuspocus 为 npm→node；API background 清单与 DB pool 配置明确 |
| 16 | 读取 D2／Mermaid／Decompiler／forcemap 源码 | 核对辅助服务子进程 | D2→d2 CLI、Mermaid→mmdc／Chromium、Decompiler→CFR JVM、Worker→Node forcemap 均有直接源码证据 |
| 17 | `docker ps`、受限字段 `docker inspect` | 只读确认当前项目进程与 entrypoint | 项目 22 个相关容器运行；未读取环境变量或持久化数据 |
| 18 | 对 11 个明确项目容器执行 `docker top` | 取得进程／父子进程／NLWP 快照 | API 13 threads；Node 7–11；Worker 9–10；JVM 30；Hocuspocus 显示 npm→node，空闲 Worker 无瞬态 analyzer child |
| 19 | 读取 API／Worker `/metrics` 的 Go runtime 指标 | 核对 goroutine 与 thread 非一一关系 | API 18 goroutines／13 threads／GOMAXPROCS 7；Workers 15–22 goroutines／10–11 threads；仅作为 snapshot |
| 20 | 读取 analyze-runner、Java／Joern／TS analyzer、Decompiler、forcemap | 逐层确认子进程链 | Go worker→analyze-runner→可选语言 engine；不同语言层级不完全相同 |
| 21 | 搜索 Generation／Artifact／Hook processor 与 Gin middleware | 补齐后台 goroutine 与 middleware 边界 | Generation 有独立 processor goroutines；Gin middleware 使用 `c.Next()`，没有按 middleware fork |
| 22 | `view_image` 查看现有容器架构 PNG | 取得视觉基线 | 1536×1024 原图清晰；新图沿用浅色蓝青技术信息图，但不复制其数据流 |
| 23 | `apply_patch` | 建立运行时事实账本、四份 Image Gen prompt，并回写取证现状 | 成功；图片尚未生成 |
| 24 | 四次内置 Image Gen（并行） | 分别生成进程树、API 并发、Worker 执行和 GMP 首版 | 四张 1536×1024 图片成功生成；保存于 Codex generated_images 目录 |
| 25 | 人工逐图准确性审计 | 检查父子关系、箭头、术语和禁止项 | 发现 Generation 数量、API inset P 串联、Worker wait／N 注记、GMP P 数量表达四处需单点修正；未写入文章 |
| 26 | `apply_patch` | 新增四份单点 correction prompt | 成功，准备分别 edit 首版图片 |
| 27 | 四次内置 Image Gen edit（并行） | 修正 Generation 数量、API GMP inset、Worker pool 注记和 GMP P 数量表达 | 四项指定修正均成功，其余主要布局保持 |
| 28 | 第二轮人工准确性审计 | 继续检查非目标漂移与隐含语义 | 发现进程图顶部伪串联调用链、API handler→background 虚线两处歧义；进程图还需补 PlantUML／Draw.io |
| 29 | `apply_patch` | 新增 process connectors 与 API shared clients 两份 correction | 成功 |
| 30 | 两次内置 Image Gen edit（并行） | 删除进程伪调用链、改正 API handler 与 shared clients 关系 | 进程图修正成功；API 新虚线仍落到 background 边界，不采用该结果 |
| 31 | 第三轮准确性审计 | 检查全项目覆盖和图例语义 | 发现 PlantUML／Draw.io 尚未出现；`one card` 图例与 grouped stores 不完全一致 |
| 32 | `apply_patch` | 新增 API 删除歧义线与进程底部服务补齐 correction | 成功 |
| 33 | 两次内置 Image Gen edit（并行） | 删除 API 歧义线；补 PlantUML／Draw.io 并修订进程图例 | 两项目标成功；API 图已无 handler→background 假关系，进程服务覆盖补齐 |
| 34 | 第四轮父子关系审计 | 核对 Worker 瞬态子进程层级 | 发现 layout-forcemap 被视觉挂在语言 engine 下；源码实际 parent 为 worker，需要最后一次纠正 |
| 35 | `apply_patch` | 新增 layout-forcemap parent correction | 成功 |
| 36 | 第五次内置 Image Gen edit | 把 `layout-forcemap` 从语言 engine 下移出，明确它由 Worker 在分析成功后按需直接启动 | 成功；进程图父子关系与源码一致 |
| 37 | `cp`、`sha256sum`、`file`、`identify` | 把四张最终图复制到研究笔记 assets，并核对文件格式、尺寸与 checksum | 四张均为 1536×1024 RGB PNG；只复制最终采用版本 |
| 38 | `apply_patch` | 在文章 5.1 后加入 5.2 四图专题，并把原 5.2 顺延为 5.3 | 成功；未新增 Mermaid |
| 39 | `pwd`、`git status --short`、`sed` | 检查工作树、命令记录和文章新章节 | 仅任务审计文档待提交；正文与四图引用已写入 |
| 40 | `rg`、`tail`、`sed` | 检查章节尾部源码锚点、事实账本和设计稿 | 确认 5.2.1–5.2.4 均存在；源码锚点需补充运行时结构入口 |
| 41 | `rg --files`、`rg -n` | 精确核对 Dockerfile、entrypoint、API background、Worker pool 与 subprocess 的真实路径／符号 | 路径和符号均存在，可安全写入锚点表 |
| 42 | `apply_patch` | 补充运行时结构的源码锚点，并回写本轮审计记录 | 成功 |
| 43 | `sed` | 读取文章系列的 Markdown 与 Mermaid 验证脚本 | 确认脚本使用绝对研究笔记目录，并真实检查本地链接、源码锚点和 Mermaid 解析 |
| 44 | `verify-articles.js`、`verify-mermaid.mjs`、专项 Node 断言、`file` | 运行文章、图片与新增章节门禁 | 14 篇、79 个本地链接、55 个 Mermaid 全绿；5.2 无 Mermaid；四张图片逐字节一致且格式正确 |
| 45 | `update_plan` | 更新实施进度 | 图像、正文、锚点均完成；进入 Git 交付闭环 |
| 46 | `apply_patch` | 写入最终资产指纹、验证记录与本轮命令日志 | 成功 |
| 47 | `apply_patch` | 新增交付总结 | 成功；实施、事实边界、回滚和闭环结论已落盘 |
| 48 | `git diff --check`、`git status`、`git diff`、`find`、`rg` | 提交前核对 whitespace、变更范围、任务文件集合与 task-id | 无 whitespace 错误；仅上一任务 push 闭环日志和本任务审计目录待提交；七份核心任务文档 task-id 一致 |
| 49 | `git add`、`git diff --cached --check/name-status/stat` | 只暂存两组审计文档并检查提交范围 | 21 个文件、669 行新增；无产品源码、图片或研究笔记进入正式仓库；cached whitespace 门禁通过 |
| 50 | `git commit`、`git push` | 以普通提交和普通推送交付任务审计文档 | 使用华文 commit 正文、task footer 与 `Co-Authored-By`；不绕过 hooks |
| 51 | `git commit` | 提交两组任务审计文档 | 成功生成 `7a58b68596a9942ee382c1159439ea975fc66083`；21 个文件、671 行新增；产品源码未进入提交 |
| 52 | `git push`（普通推送） | 运行 monorepo pre-push gate 并推送 | 后端 coverage 47.2%／floor 45%；223 个 Vitest 文件、1,536 个测试和 Next build 全绿；`main` 推送成功 |
| 53 | `git status`、`git rev-parse`、`git log` | 核对首轮 push 闭环与提交消息 | 工作树干净，HEAD 与 `origin/main` 同为 `7a58b685`；发现首提交命令把换行转义保留为字面量，闭环提交改用 here-doc 保证 task／co-author trailer 格式正确 |
| 54 | `apply_patch` | 回写 Git 交付证据和首提交消息格式审计 | 成功 |
| 55 | `git add`、`git diff --cached --check`、`git commit -F -`、`git push` | 提交并普通推送交付闭环记录 | 使用 here-doc 写入正确分段的华文正文、task trailer 与 `Co-Authored-By` trailer；不改产品源码、不绕过 hooks |
| 56 | `git commit --amend -F -`、`git interpret-trailers --parse` | 修正闭环提交 trailer 行首的误缩进并在推送前验证 | 首次闭环 commit 尚未推送；使用无缩进 trailer 安全 amend，并以 Git 原生 parser 核验 |
