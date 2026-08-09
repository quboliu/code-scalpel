# 命令与工具记录

task-id：`202608082241-runtime-diagrams-zh`

| 序号 | 命令／工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | 用户确认中文图方案 | 取得实施授权 | 四张英文图保持不变，各自下方新增中文版 |
| 2 | 完整读取 Image Gen `SKILL.md` 与 `prompting.md` | 加载本轮图片本地化规则 | 选择内置 `text-localization` edit；本地图片先 `view_image`，每个资产独立调用且非破坏性保存 |
| 3 | `date`、`git status --short` | 生成 task-id 并检查工作树 | task-id 为 `202608082241-runtime-diagrams-zh`；正式仓库工作树干净 |
| 4 | `update_plan` | 建立五步实施计划 | 术语表与翻译范围进入进行中 |
| 5 | `apply_patch` | 创建需求、现状、设计和命令记录 | 成功；尚未编辑图片或文章 |
| 6 | 四次 `view_image(detail=original)`（并行） | 按 Image Gen skill 要求查看本地 edit target，并核对全部原图文字与拓扑 | 四张 1536×1024 英文原图均清晰可读；建立逐图翻译白名单 |
| 7 | `apply_patch` | 保存四份精确 text-localization prompt | 成功；未列出的技术文字全部要求 verbatim 保留，拓扑列为不可变量 |
| 8 | 四次内置 Image Gen edit（并行） | 以英文原图为 edit target 生成四张中文说明版 | 四张 1536×1024 首版均生成成功，原图未覆盖 |
| 9 | 人工逐图审计 | 核对专业术语、中文文字、数字、节点、箭头和分区 | 进程图、API 图、GMP 图可作为候选；Worker 图右侧蓝色说明的 `Autoscale` 拼写漂移，需要单点纠正 |
| 10 | `apply_patch` | 保存 Worker 图的单点 correction prompt | 成功；限定只修 `Autoscale`，其余全部不变 |
| 11 | 内置 Image Gen edit | 尝试修正 Worker 图蓝色说明的 `Autoscale` | 未奏效；错误拼写仍存在，候选图不采用 |
| 12 | `apply_patch` | 保存第二份字符级 correction prompt | 成功；明确目标位置及 `A-u-t-o-s-c-a-l-e` 字母序列 |
| 13 | 内置 Image Gen edit | 第二次尝试按字符修正 `Autoscale` | 仍被模型写成错误字母序；候选图不采用 |
| 14 | `apply_patch` | 改为删除蓝色说明中的冗余术语，只保留中文解释和正确的 `workerLoop goroutine` | 成功；黑色卡片的 `autoscale loop` 保持不变 |
| 15 | 内置 Image Gen edit | 把 Worker 图右侧蓝色说明改为纯解释句，消除错误伪术语 | 成功；说明为“仅控制 workerLoop goroutine 数量，不改变容器数量”，`autoscale loop` 卡片保持正确 |
| 16 | `sha256sum`、`cp`、`file`、`sed` | 确认英文原图 checksum 未变，复制四张最终中文版并检查格式、文章落点 | 英文 checksum 与上一任务一致；四张中文图均为 1536×1024 RGB PNG；只复制最终候选 |
| 17 | `apply_patch` | 在每张英文图下方插入对应中文版 | 成功；顺序为英文图 → 中文版标签 → 中文图 → 原正文，未新增 Mermaid |
| 18 | `update_plan` | 更新实施进度 | 图片生成、审计、保存和文章插入完成；进入门禁与 Git 闭环 |
| 19 | `verify-articles.js`、`verify-mermaid.mjs`、专项 Node 断言、`git status`、`git diff --check` | 验证文章系列、双图顺序、原图不变、中文输出一致性与工作树 | 14 篇、83 个本地链接、55 个 Mermaid 全绿；四组顺序正确；原图 checksum 未变；中文图与最终输出一致；仅本任务目录未跟踪 |
| 20 | `apply_patch` | 写入验证记录、资产指纹与交付总结 | 成功 |
| 21 | `git status`、`find`、`rg` | 提交前核对变更范围、任务文件集合、task-id 与文章双版本引用 | 正式仓库只有本任务目录；六份核心文档 task-id 一致；文章四个中文版标签和路径均存在 |
| 22 | `git add`、`git diff --cached --check/name-status/stat`、`git commit`、`git push` | 只提交并普通推送任务审计文档 | 使用华文正文、正确 task／co-author trailers，不绕过 hooks |
| 23 | 第一次 `git push` 与轮询 | 运行 monorepo pre-push gate | 后端 gate 已通过并进入前端 Vitest；随后会话结束且末次轮询返回 unknown process id，未取得最终退出码；`origin/main` 未推进，按失败处理并落盘 |
| 24 | `git status --branch`、`git rev-parse`、`git log` | 以 Git 状态确认首次推送终态 | 本地 `cde165ac` 比 `origin/main` 的 `97c5bfcc` ahead 1，工作树原本干净；准备不绕过 hooks 重新普通推送 |
| 25 | 第二次 `git push` | 重新运行完整 pre-push gate | 后端 gate 通过；前端 Vitest 的 `codesets-list-i18n.test.tsx` 发生 1/2 用例失败，hook 正确拦截推送，未绕过 |
| 26 | `npm run test -- src/__tests__/codesets/codesets-list-i18n.test.tsx` | 单独复现第二次 push 的失败用例 | 1 文件、2 测试全部通过，exit 0；未复现失败，支持其为全量并发时序波动而非本轮文档变更造成的稳定回归 |
| 27 | `apply_patch` | 落盘第二次 push 失败和症状级复现证据 | 成功；准备再次普通推送并重跑完整 gate |
