# 工程铁规矩（Iron Rules）

> 一句话定位：本文件是 Code Scalpel 项目从立项至今，在开发 / 调试 / 改代码 / 重构 / 验证 / 部署 / 多 agent 编排全过程中，用真实事故换来的硬性纪律总集。
>
> 适用对象：所有 dev-time agent（Claude Code / Codex / antigravity 等）与人类协作者。本文件是经验提炼层，工程纪律的规则源头仍以 `CLAUDE.md`（= `AGENTS.md`）为准；本文件与之冲突时，以 `CLAUDE.md` 为准，并按文末「冲突 / 过时清单」提报。
>
> 每条规矩的写法：① 一句话规矩 → ② Why（为什么，附真实事故）→ ③ How to apply（怎么落地）。不空话、不罗列。

---

## 一、强制工作流与任务分级

### 1.1 先分析、后设计、再实施、再验证、最后闭环——不许跳步

- **规矩**：任何涉及代码 / 配置变更的任务，必须按「需求分析 → 现状分析 → 方案设计 → 代码改动 → 部署验证 → 交付闭环」顺序走；未完成需求 / 现状 / 设计三步，不许动代码。
- **Why**：本仓库工程纪律的根基。跳过现状分析直接改代码，是后面所有「修了好几轮才发现 bug 不在这一层」事故的共同前因（见 `docs/lessons/debug-discipline-no-guessing.md`：现状分析跳过了 `<main>` overflow 这一层，注意力被无限滚动绑死，绕了七轮）。
- **How to apply**：每个任务在 `agentic/tasks/<task-id>/` 下产出对应文档（`01-requirements.md` / `02-current-state.md` / `03-design.md` / `04-verification.md` / `05-delivery.md` / `commands.md`）。现状分析必须列「嫌疑列表 + 排除依据」，不是只描述看到的相关代码——没显式说明「为什么排除某层」就不算分析过。

### 1.2 任务分级决定产出文档量

- **规矩**：按改动风险定级 S / A / P，产出对应文档。
- **Why**：S 级（typo / 单文件 <20 行）走全流程是浪费；P 级（DB 结构 / 公共接口 / 鉴权 / 支付 / 生产配置 / 部署脚本）少一份风险评估就可能酿生产事故。
- **How to apply**：S → `01` + `05`（可简化）；A → 5 份完整文档；P → 5 份 + 风险评估 + 回滚方案 + 灰度建议 + 监控观察点。豁免任务（纯问答 / 纯阅读 / KI / 纯翻译）仍必须落 `05-delivery.md` 一段式摘要，不得只在对话里口头说。

### 1.3 命令与工具调用必须落盘

- **规矩**：所有任务（含豁免）的 shell 命令与工具调用如实记录到 `commands.md`，失败命令也记。
- **Why**：失败命令是后续复盘的一手证据；只记成功的会丢掉「为什么走了弯路」。
- **How to apply**：构建 / 测试 / 搜索 / 外部工具调用必记（纯查看可省）；失败要注明失败原因。

---

## 二、调试纪律（证据驱动）

> 总纲：修 bug 必须靠证据说话，不靠猜测。证据来自日志、指标、HTTP 响应、浏览器 Console、数据库返回等一手观测，不来自「代码读起来应该是这样」的脑内推演。完整原则见 `docs/engineering/debugging.md`，真实案例见 `docs/lessons/debug-discipline-no-guessing.md`。

### 2.1 同一 bug 修两次没解决 → 立刻停手

- **规矩**：同一个 bug 修两次仍未解决，禁止再写第三次修复代码；必须先把假设变成证据。
- **Why**：`/graph-templates` 滚动失效案例里，前四轮全在「无限滚动」这一层换 observer / 换监听元素 / 加 RAF，每版都「逻辑自洽」，但 bug 根本在三层之外的 `immersive-mode.tsx`（`pathname.includes('/graph')` 子串误匹配 `/graph-templates`）。每轮都觉得「下次肯定对」是赌徒心理，不是工程。
- **How to apply**：第二次没好就照「调试模式切换检查清单」走——停手；写一句「我之前以为根因是 ___，证据是 ___」（写不出证据栏 = 从没验证过）；在症状被用户看到的那一层加结构化日志；触发症状取真实数据；圈出第一个与假设不符的字段，反向追到代码；改一行再用同一份验证复测。多轮失败时同时见 §五的并行编排策略（并行派 codex/agy/Explore + 自己拿症状证据）。

### 2.2 日志要回答「哪条假设是错的」，不是「代码跑到哪儿」

- **规矩**：把每一个「我以为是 X」的前提都打成一个日志字段输出，让事实直接说话。
- **Why**：决定性的那行日志是 `overflowY: 'hidden'`——单独一个字段就推翻整个故事。如果只打 `console.log('check called')`，这行永远不会出现，用户贴回日志也看不到根因。
- **How to apply**：差的日志 `'check called'`；好的日志把 `overflowY / scrollHeight / hasNextPage / loaded` 这类前提全当字段输出。日志要写在「症状一定会经过的那一层」，不是「你以为有 bug 的那一层」。

### 2.3 不得用「代码能跑」替代症状级验证

- **规矩**：`npm run build` 通过 / `curl` 200 / 单测通过 / 镜像里有新字符串，都只是「代码能跑」的证据，不是症状级证据。
- **Why**：`graph-templates` 案例每轮 `04-verification.md` 都堆一堆 ✅，没有一条来自「用户实际看到的那个浏览器」。本次会话（2026-06-03）图卡片缩略图 / 预览修复中，subagent 的 `npx tsc --noEmit` + `npm run build` 全过，但 live 上仍破图 / 预览空白 / 截断——只有 puppeteer 截图 + measure（量 svg 宽高、数 node/edge）才抓出来。
- **How to apply**：验证项必须和需求里的症状一一对应（需求写「滚轮无法触发分页」，验证就在浏览器滚一次看 Network 第二页请求）。没有症状级证据的任务，`05-delivery.md` 只能写「代码已就绪，等待症状级验证」，不能写「可发布」。前端一律走 frontend-verify skill（见 §四）。

### 2.4 嫌疑范围必须主动扩层；用户说「还是不行」是黄牌

- **规矩**：修两次没好，把怀疑面从「直接相关层」向外扩到上游层 / 横切层（路由、布局、CSS、缓存、CDN、配置、权限）；听到「还是不行」第一秒就把当前根因解释降级为待验证假设。
- **Why**：bug 经常不在你正盯着的文件里（根因在从没怀疑过的 `immersive-mode.tsx`）。上一次任务的根因解释是假设不是事实（前置任务说「GraphRenderer 抢滚动」，下意识继承这心智模型导致新一轮在小框框里打转）。
- **How to apply**：开修前列嫌疑列表（直接相关层 / 上游层 / 横切层）；修两次没好就向外扩一层；症状再现时重新验证旧结论，不当公理。

### 2.5 先取证再定因，别让初始假设带偏

- **规矩**：定因前先取一手证据；初始假设与证据冲突时，推翻假设而不是迁就假设。
- **Why**：本次会话缩略图破图最初被假设为「没生成缩略图」，但 DB + curl 证据（所有图 status=ready 但 owner 图代理 404）推翻了它，真因是 serving 层 builtin-only。CORS 案例同理：`/diagram-sets Failed to fetch` 被脑补成「auth 漏」改了一通，浏览器根本进不到 401，CORS 拦在前面，fresh subagent 用 CDP 看 Network 才定位。
- **How to apply**：报 "Failed to fetch" 第一步不是 curl（curl 看不到浏览器 CORS 拦截），打开 DevTools Network 或用 CDP / headless chromium 抓真实 preflight + response headers。

---

## 三、改代码与重构

### 3.1 零功能损失：被重构的模块功能只许升级、不许降级

- **规矩**：旧路径有的能力，新路径必须等价迁移 / 重构到位（或更强）；不许「优雅降级」当借口、不许「已知 gap / graceful degradation」当借口。
- **Why**（2026-06-03 用户硬性要求，统一 Agent Harness arc 期间反复强调，见 ADR 0016 §十）：用户在造 CC 同级 harness，要的是工程质量不是 demo。典型反例：统一循环一度无任何向量 / 语义检索 tool，而旧 `pkg/rag/HybridRetriever` 有「图 + 向量 embedding + 关键词」——「把语义检索丢了」就是降级。
- **How to apply**：退役旧路径前逐项验证新路已覆盖旧路全部行为；QA 的 graph edges（旧路从 `GetSubgraphByEntityIDs` 取）、pipeline 面板这类不是 gap，是必须等价实现的功能。派 subagent 做迁移 / 重构时，把「零功能损失 + 标准重构 + 对等才 cutover」写进 prompt。

### 3.2 对等才许 cutover

- **规矩**：strangler 切换前（Draw 的 `unifiedEnabled`、QA 的 `UNIFIED_QA_ENABLED` 等开关），新路必须与旧路逐项功能对等才切；达不到对等不许切。
- **Why**：strangler 的旧路保留期 = 补齐对等的窗口，不是提前 cutover 的许可。QA 面板回填第一版反例：subagent 在 adapter 里 re-parse 截断的 tool 输出字符串、给每种 tool 猜 JSON 形状，单测（合成形状）过、live（真实形状）不工作，且把 graph edges/pipeline 标成「已知 gap」——被用户当场打回。
- **How to apply**：cutover 前逐项核对功能清单；类型安全、复用既有类型（type-switch 在 `neo4jclient.PackageSummary` / `CypherQueryResult` 等具体类型上，别 re-parse 字符串猜形状）；单测用真实类型形状不用合成形状（否则「单测过 ≠ live 可用」，见 §四真实数据纪律）。

### 3.3 同一问题翻车 → 回共享组件做根本解，别在调用点继续打补丁

- **规矩**：同一问题改两次还翻车，就别在各调用点继续打补丁，回到共享组件 / 共享路径做根本解（标准重构，不许七拼八凑）。
- **Why**（2026-06-03 图 contain 显示案例）：前两版在各调用点用 tailwind 任意选择器（`[&>svg]:h-auto`、`[&>div]:h-full`、`[&_svg]:max-h-full`）逐个打补丁，对 mermaid（width=100%+max-width）和 plantuml（显式宽高）不同 svg 反复翻车；最终在共享 `GraphRenderer` 加 `fit` prop（viewBox + preserveAspectRatio=meet）才是标准解。
- **How to apply**：发现同类补丁在多个调用点重复出现，就是「该上提到共享组件」的信号；在共享层一次解决，调用点只传参。

### 3.4 改一处会暴露潜伏 bug，渲染类组件 DOM id 必须全局唯一

- **规矩**：改动会让原本不并发的代码路径并发起来，潜伏 bug 会显形；渲染类组件生成的 DOM id 必须全局唯一。
- **Why**（2026-06-03）：让封面也客户端渲 mermaid，触发了 `renderMermaid` 用每实例 renderId（都从 1 起）当 DOM id → 同页两个 mermaid svg id 冲突（`mermaid-1`）→ `<style>#mermaid-1` 与 marker `url(#…)` 碰撞 → 一个 svg 有尺寸但内容空白。「svg 有尺寸但空白」是 id 冲突 / 样式作用域的典型症状。
- **How to apply**：renderId 用全局自增 / uuid，别用每实例从 1 起的计数器；遇到「元素有几何但内容空白」优先怀疑 id 冲突或样式作用域，而不是数据没来。

---

## 四、验证

### 4.1 验证必须打真实 deployed endpoint，走用户实际路径，绝不 simulate

- **规矩**：验证步骤必须复现用户实际走的那条路径，打真实 endpoint、看真实日志 / 截图 / DB 返回；绝不用自己手工构造的简化模拟代替。
- **Why**（2026-05-27 graph-files-only 案例，用户第二次点名）：用 `cypher-shell` 手工跑 query 并手工加了 `WHERE n.project_id` 过滤，模拟出 95% 命中率宣称修好；但前端实际的 Cypher 根本没有 `project_id`，跨所有 project 扫 + LIMIT 10000，tokio 项目 file tree 完全空白。模拟用的是「我自己构造的正确输入」，绕过了真 bug（系统实际产生的输入）。
- **How to apply**：grep 出调用方实际发出的请求（确切参数 + cypher/SQL 字符串）→ 用完全相同的参数打 deployed endpoint（不要自己「优化」或「补全」）→ 看真实返回 → 改完用同样真实路径复测。禁止：cypher-shell 手工补 project_id、写 Python 脚本模拟前端逻辑、只验 build/curl 200/单测。

### 4.2 前端验证用 frontend-verify skill，做症状级 + 压力条件验

- **规矩**：验证前端不要再现写 puppeteer 脚本，统一走 `frontend-verify` skill（截图 + 量 DOM 几何 + console error 门禁）；布局 / 交互验收必须在压力条件下做，不只查「元素有无」。
- **Why**：build 通过 ≠ 视觉 / 行为正确（见 §2.3）。布局 bug 常只在特定条件显形：Cody polish 阶段连漏 3 个同类 bug 都是用户发现——残留 `relative` 覆盖 `fixed`（只在长落地页 1938px 显形，短页面碰巧 ≈ 顶部）；shellWidth 初值用错（只在跨 layout remount 显形）；漏 `flex flex-col`（只在内容溢出需滚动时显形）。
- **How to apply**：`/frontend-verify` 或 `node .claude/skills/frontend-verify/verify.cjs shot <url> [out]`（console error 当门禁，有错退码 1）。压力条件清单：fixed/悬浮 → 长页面滚动 N px 后断言 `position:fixed` 且坐标不随 scrollY 变；挂载形态 → 跨路由 remount 后断言初始几何无意外动画；滚动容器 → 发足够内容撑溢出后断言 `scrollHeight>clientHeight` 且 `scrollTop` 可移（别用刚好装下的短数据）；响应式 → 窄视口 <768 断言退化布局。token 走 shell env，绝不 echo/落盘（见 §六）。Monaco/Mermaid 经 CDN 异步加载有 headless 假阴性，多等 / 重载再判。

### 4.3 隔离前端栈：NEXT_PUBLIC_API_URL 必须烤进镜像，curl 后端 200 ≠ 浏览器走那个后端

- **规矩**：Next.js `NEXT_PUBLIC_*` 是 build-time inline，compose 的 `environment:` 改不了已编译的客户端 bundle；隔离栈 frontend 必须有 `build:` 段 + `args: NEXT_PUBLIC_API_URL`。
- **Why**（task 202605311117 白验证一轮）：本仓 `web/app/Dockerfile` baked `localhost:8080`，`resolveApiBase()` 只改写 hostname 不改端口。隔离栈后端在 :8480，若只在 compose 写 runtime env、不传 build arg，浏览器实际打到 main 栈 :8080 → 症状极迷惑：curl 隔离后端全绿，但浏览器看到 main 栈数据 / 新端点 404。这是「真实数据纪律」的前端变体。
- **How to apply**：`docker build --build-arg NEXT_PUBLIC_API_URL=http://<ip>:<隔离端口>/api/v1` 重建后，`docker exec ... grep <ip>:<port> /app/.next/static` 确认 baked 进去；验证 bug 修复必须用浏览器真实路径（headless puppeteer 注入 token + 抓 network），不能只 curl 后端。

---

## 五、多 agent 并行编排

### 5.1 Claude 是组长（主持者），codex 干实现脏活，Claude review 不盲信

- **规矩**：实施中可派 codex 写代码 / 讨论 / 审核，但 Claude 是主持者，负责 review codex 产出以及它的审核意见是否正确，不得盲目采纳。
- **Why**：codex（尤其 spark）会给出看似合理实则有坑的建议。实例：spike 审核中 codex 建议用 `useTransform([dragX,isFs],…)` 派生 `renderX` 绑 `style.x`，但 motion 的 `drag` 必须写入 style 绑定的 motion value，派生的 useTransform 是只读的会让 drag 失效——Claude 当场纠正为「drag 直接绑 dragX/Y，进全屏 animate 归零 + 禁 drag」。
- **How to apply**：派 codex 审核后自己逐条核验其结论，发现错误当场指出纠正。

### 5.2 实施派 codex 用默认档（fast + gpt-5.5 + xhigh），后台跑必须 `< /dev/null`

- **规矩**：本仓实施阶段派 codex 写代码，用 `~/.codex/config.toml` 当前默认值（service_tier=fast / model=gpt-5.5 / model_reasoning_effort=xhigh），无需任何 `-c` 覆盖；后台 `run_in_background` 跑 `codex exec` 必须在命令末尾加 `< /dev/null`。
- **Why**：用户先说「gpt-5.5 high」随即纠正为「还是用 fast 的 xhigh」，最终是 xhigh。codex exec 在非 TTY 下除了把参数当 prompt，还额外读 stdin 作补充输入；后台运行时 harness 留着 stdin 管道不关，codex 死等 EOF，输出 0 字节、卡在 `Reading additional input from stdin...`，曾导致一次 S-3 复审挂死。
- **How to apply**：`codex exec "$(cat /tmp/prompt.md)" > /tmp/out.md 2>/tmp/err.log < /dev/null`。卡住先 `tail err.log`：停在 "Reading additional input from stdin" 即此病，`pkill -f "codex exec"` 后带 `< /dev/null` 重发。codex 默认模型 `gpt-5.5`（ChatGPT 账号不支持带 `-codex` 后缀的名字）。

### 5.3 复杂活 codex 双跑 + Claude 选优，简单活并行派 agy

- **规矩**：复杂 / 高风险 / 需语义判断的活让 codex（spark + gpt-5.5 xhigh 双跑）实施 + Claude 选优；简单 / 独立 / 机械化的活并行派 agy，压缩 sprint wall-clock。
- **Why**：codex 双跑成本高，应留给真正需要语义判断的活。实测倾向 GPT-5.5 高档（常一次过 build/test/vet、严格遵循 scope、测试更全）；spark 常 build failed（unused import）/ 越界改 main.go / log 远多（multi-pass debug）；极少数 spike 任务（抽 helpers）spark 更工整胜出。用户允许时 spark 较弱可只派 gpt55 单跑省 token。
- **How to apply**：每条主任务建 2 个 worktree（`feat/<task>.spark` + `feat/<task>.gpt55`），同 prompt 同 base commit，两个 background 都通知再 diff 选优 cp 到 main。agy 边界：print 模式不能可靠读本仓库（permission-prompt 循环常 8min 超时空跑），只适合不需读仓库的纯 LLM 推理（命名建议 / 文本润色 / 出图）；要读仓库改派 Explore subagent。codex sandbox 写不了 `.git/worktrees/.../index.lock`，自己 commit 不了 → Claude 端 cp 文件后自己 `git add + commit`。

### 5.4 worktree 里的 codex 绝不碰 live docker stack

- **规矩**：派 codex 到 worktree 实施时，brief 绝不能让它 `docker compose up/down/--force-recreate` 操作共享 live stack；docker 验证只允许 `docker build`（不碰运行容器），recreate 由 Claude 在主仓库做。
- **Why**（2026-05-28 v1.4 #5 joern-slim 事故）：`deployments/docker-compose.yml` 用固定 `container_name: codescalpel-*`（无 project 前缀）+ 相对 bind mount `./.data/...`。codex 在 worktree 跑 `docker compose up -d --force-recreate worker-*`，compose 复用同名容器但 bind mount 解析成 worktree 的空 `.data/` → 主 DB 卷被重指到空目录 → server 重新 bootstrap seed → 数据「丢失」（实际卷被串）。多 codex 并行 + live stack 尤其危险。
- **How to apply**：恢复办法——主仓库 `.data/` 数据还在（root-owned），从主仓库目录 `docker compose up -d --force-recreate postgres neo4j minio server` 把卷绑回主仓库即恢复；`docker inspect codescalpel-postgres --format '{{range .Mounts}}{{.Source}}{{end}}'` 看 bind mount 指哪。长期修：compose 加显式 `name:` project 或改 named volume。

### 5.5 评审 CLI 工具的非交互调用与陷阱

- **规矩**：派 gemini / opencode / agy / codex 做评审或实施，用各自的非交互模式，并避开已知 flag 陷阱。
- **Why**：agy 三个陷阱实测翻过车——flag 顺序（`agy -p --print-timeout 540 "<prompt>"` 把 540 当 prompt）；沙箱选错（设计顾问角色用 `--dangerously-skip-permissions` 让 agy 自作主张 reset PG job / 重启 worker / 读不该读的文件）；超时丢失（不加 `--print-timeout` → 5min hard cut silent 超时空文件）。
- **How to apply**：评审只读 → `gemini -p "<prompt>" --approval-mode plan --skip-trust`、`opencode run "<prompt>"`、`agy -p --print-timeout=15m --sandbox "$(cat brief.md)"`（prompt 放最后、时长带单位 m/s、显式 timeout 起步、设计角色用 `--sandbox` 不用 skip-permissions）。codex 评审 `codex exec -s read-only`。评审 prompt 明确「只评审、不改文件」，让它读 `agentic/tasks/<task-id>/` 设计文档。

---

## 六、凭证与安全

### 6.1 LLM 凭证只走 shell 替换，绝不 echo / 落盘明文

- **规矩**：使用 LLM 凭证时确保凭证不暴露在上下文中——取 key 永远走 shell 替换，不让 key 落到 bash 输出 / 参数 / 文件 / 文档。
- **Why**：上下文里的 token 都可被前端 UI 抓取和审计，凭证 leak 会泄露真实账号。
- **How to apply**：取 key 用 `"$(awk -F= '$1=="DEEPSEEK" {print $2}' /path/.api_key | tr -d '\r\n ')"`，让 shell 在进程间传值；禁止 `cat .api_key` / `printenv | grep KEY` / `echo $DRAW_AI_API_KEY`；看文件结构用 `awk '{print NR, length($0)}'` 或 `wc -c` 只输出长度 / 行数；写文档 / commit 只写变量名和取法，不写值。`.api_key` 是 `<PROVIDER>=<value>` 多行格式，必须 awk 抽行——直接 `cat` 当 key 会把多行压成一行变无效（错误：`Authentication Fails, Your api key: ****<last4> is invalid`）。

### 6.2 CORS：不用 credentials:include，用 Bearer token

- **规矩**：写调本项目 server API 的 fetch，不要用 `credentials: 'include'`，要用 `Authorization: Bearer <token>`（从 `localStorage.getItem('token')` 读）。
- **Why**：server CORS middleware `AllowCredentials=false`。CORS spec 强制 credentials 模式下响应必须含 `Access-Control-Allow-Credentials: true`，否则浏览器丢弃响应、fetch 抛 `TypeError: Failed to fetch`。
- **How to apply**：复制 `web/app/src/app/(dashboard)/draw/hooks/useDiagramSets.ts` 的 `authHeaders()` 模式。报 "Failed to fetch" 第一步不是 curl（见 §2.5）。

---

## 七、Git 与文档语言

> 完整 git 全场景规则见 `agentic/workflows/git.md`，本节只列最易踩的硬约束。

### 7.1 commit message 正文一律中文，type 前缀保英文

- **规矩**：`type(scope):` 前缀因 conventional commits 保英文（feat/fix/refactor/docs/test/chore）；`<summary>` + body + footer 用新加坡中文；技术名词与代码标识符（函数名、文件名、proto enum、命令行）保原英文不硬翻译。
- **Why**：与全文档语言规则一致；用户 2026-05-26 明确要求写入 AGENTS.md。
- **How to apply**：`task: <task-id>` footer 与 `Co-Authored-By` 行保持原样。反例：整段英文 body。

### 7.2 task-id 三处一致

- **规矩**：`task-id`（格式 `YYYYMMDDHHMM-<task-slug>`，精确到分钟）、目录名、commit message 的 `task:` 字段必须完全一致。
- **Why**：task-id 是任务文档与代码变更的唯一关联键，不一致会断开变更历史追溯链。
- **How to apply**：建 `agentic/tasks/<task-id>/` 时定下 id，commit footer 直接复用。

### 7.3 worktree 建在仓库父目录，rebase 优先，禁止裸 force

- **规矩**：feature 用 `feat/<task-slug>` worktree、fix 用 `fix/<task-slug>` worktree，必须建在仓库父目录（禁止在仓库内部建）；同步优先 `git pull --rebase`，rebase 后推送用 `--force-with-lease`（禁止 `--force`）。
- **Why**：仓库内部 worktree 会污染主仓 working tree；`git pull`（不带 rebase）产生无意义 merge commit；裸 `--force` 会覆盖他人 push。
- **How to apply**：commit / push 只在用户要求或满足「最小闭环 + 验证已执行 + 范围清晰」时主动做；在默认 main 分支时先 branch。

### 7.4 所有落盘文档用新加坡中文

- **规矩**：所有需要落盘保存到仓库的文档（需求 / 现状 / 设计 / 验证 / 闭环 / handoff / ADR / 总结等）必须用新加坡中文；引用英文原文以中文说明为主，英文仅作必要补充。
- **Why**：项目硬规则，保证文档体一致可读。
- **How to apply**：技术名词 / 代码标识符保留英文不硬翻译；本文件本身即遵循此规则。

---

## 八、Docker 与部署陷阱

> 完整 Docker 资源约束见 `docs/engineering/docker.md`。本机磁盘是稀缺资源，BuildKit 默认无 GC，历史曾占满 570 GB。

### 8.1 BuildKit GC 不许关，临时容器必须 --rm，prune 有禁忌

- **规矩**：每次 `docker compose --build` 后让 daemon.json builder GC 自动回收（20GB 上限已配）；`docker run` 临时容器必须 `--rm`；不要 `docker system prune --volumes`（误删用户数据），不要关 builder.gc。
- **Why**：BuildKit cache 反复留 `[builder] COPY . .` 旧层永不自删，单层可达 8GB；留下 `Exited(非0)` 容器会引用 image 阻止 prune；`--volumes` 会误删 named volume 用户数据；关 GC 历史已证明必然涨满磁盘。
- **How to apply**：连续多次 rebuild 后 `docker image prune -f`；build 失败 `docker builder prune -f --filter 'until=1h'`；总占用破 100GB 跑 `docker container prune -f && docker image prune -f && docker builder prune -af --filter 'until=24h'`。换机器先复制 `/etc/docker/daemon.json` 再启 stack。

### 8.2 AutoMigrate 卡死无日志 = 被锁，查 pg_stat_activity 杀僵尸事务

- **规矩**：server 启动 AutoMigrate 卡在某条 migration 后无新 SQL 流（GORM 本逐条打 SQL，静默 = 被锁不是慢），先查 `pg_stat_activity` 找阻塞的 idle-in-transaction，别先 restart 容器。
- **Why**（2026-05-30）：bootstrap 的 `ALTER TABLE ... DROP CONSTRAINT` 需 ACCESS EXCLUSIVE 锁，被持表锁的连接挡住。实测元凶是 `client_addr=172.18.0.1`（docker 网关 = 宿主机进程）的 idle-in-transaction 连接挂了 ~18 小时——是早先在宿主机直接跑 worker/server 泄漏的僵尸事务，不是受管容器；restart 容器无效。
- **How to apply**：`docker exec codescalpel-postgres psql -U postgres -d codescalpel -c "<pg_blocking_pids 查询>"` 看 blocking tree；确认是长 idle-in-transaction 废弃连接（看 state_change / client_addr）；`SELECT pg_terminate_backend(pid) ... WHERE state='idle in transaction' AND state_change < now()-interval '10 minutes';` 杀掉。

### 8.3 新部署默认样例已自动化，重置数据卷用临时容器

- **规矩**：新部署 code-scalpel 默认就有完整样例数据（task 202605181059 起自动化），不再需手动操作；重置 root-owned 的 bind mount 数据卷必须用临时容器。
- **Why**：空数据库下 UI 没东西可点 / 可分析，无法验证「真实场景完整闭环」。bind mount 在 host 上是 root 拥有，普通用户删不动。
- **How to apply**：`docker compose -p <stack> -f deployments/docker-compose.<...>.yml up -d` → bootstrap 自动 seed（diagram_sets builtin + documents + card_decks）；上传样例项目跑 `./scripts/seed-gin-codeset.sh`；重置卷 `docker run --rm -v "$PWD/...:/d" alpine sh -c "rm -rf /d/postgres /d/minio && mkdir -p ... && chmod 777 ..."`。

### 8.4 worktree 内绝不落 root 卷，否则删 worktree 被 Permission denied

- **规矩**：在 worktree 里跑隔离/验证栈时，数据卷绝不用仓库相对路径 bind mount（`./.data*`）；必须走 named volume、worktree 外绝对路径、或 tmpfs（一次性验证优先 `scripts/test-stack.sh`）。
- **Why**（2026-06-10）：容器以 root 跑 + compose 相对 bind `./deployments/.data` → root 写出的文件落进 worktree → 非 root 当前用户删不动。删 `fix/doc-generation-chatty-output` worktree 时，`git worktree remove` 报 `Permission denied`（元凶 `deployments/.data/server-memories` 是 root 所有），git 登记已清、本地+远程分支已删，唯独物理目录只能 `sudo rm -rf` 收尾。与 §5.4「worktree 里的 codex 绝不碰 live docker stack」「同源」——都是相对 bind mount + 固定 root 容器在 worktree 内作祟。
- **How to apply**：① 首选数据别落 worktree——bind 改 named volume（删 worktree 不受影响，清理走 `docker volume rm`）或 worktree 外绝对路径；② app 容器可加 `user: "${UID}:${GID}"` 让文件归你；DB/minio 等需 root 初始化的配合方案 ①；③ 删 worktree 前先 `docker compose -p <proj> -f <verify.yml> down -v` 停栈带卷再 `git worktree remove`；④ 兜底 `sudo rm -rf <worktree-dir>`。现有 `docker-compose.*-verify.yml` 仍是 `./.data-*` 相对 bind，待改造。详见 `docs/engineering/docker.md` 同名小节。

---

## 九、杂项工具经验

### 9.1 drawio 导出优先用 MCP，本机 CLI 在 ARM64 无 GPU 漏渲染

- **规矩**：.drawio 转 PNG/SVG/PDF 优先走 drawio MCP，本机 `/usr/bin/drawio` CLI 已知坏，自写 parser 仅作兜底。
- **Why**：本机 drawio CLI 在 ARM64 Linux 无 GPU 环境沉默式漏渲染——只画标题和层标签，mxCell 内容方框全丢；SVG 导出同样不完整。task 202605182307 走「Python 解析 mxCell → 自渲染 SVG → chromium headless 截图」兜底才成功，耗时约 8 分钟（53 个 tool use），远比直接调 MCP 重。
- **How to apply**：`ToolSearch query: "drawio"` 检查 MCP 是否在 deferred tools 里，有则直接走；委派子代理时 prompt 明确「优先 drawio MCP，本机 CLI 已知坏，自写 parser 最终兜底」。兜底脚本 `/tmp/drawio2svg.py` + `/tmp/render.py` 可复用。

### 9.2 doc-creation freeform agent 只把 input.goal 喂 LLM

- **规矩**：doc-creation 的 freeform agent（经 `pkg/agent/engine.go` `RunSkillGlobal`）执行时只把 `input["goal"]` 字符串（+ skill.Prompt）传给 LLM，其余 input 字段（selection / instructions / document）不进 prompt。
- **Why**（task 202605310927 replace_range，修两次没解决后停手查 DB）：给选区精修加了 selected_text 到 input.selection，agent 仍瞎编整篇报告——因为选区根本没到 LLM，引擎只透传 goal（`executeFreeFormFiltered(ctx, sid, "", goal, options, tools)`）。
- **How to apply**：要让 agent 真正「看到」某上下文，必须把它拼进 `input["goal"]` 字符串本身（见 `agent_runner.go` docAgentInput 的 replace_range 分支）；光改 skill.Prompt 或加 input 字段无效。新加 skill 用 `upsertSystemSkill`，server 启动 re-seed 会更新已存在 system skill 的 prompt。

---

## 来源

本文件综合自以下源头（去重 + 归类 + 提炼，非拼接）：

- memory feedback / deploy 条目：`feedback_no_function_loss_elegant_refactor` / `feedback_llm_creds_handling` / `feedback_commit_message_chinese` / `feedback_cors_credentials` / `feedback_debug_multi_round_failure` / `feedback_verify_real_not_simulate` / `feedback_verify_floating_ui_long_page` / `feedback_codex_dual_model_strategy` / `feedback_codex_no_live_stack` / `feedback_codex_exec_stdin_devnull` / `feedback_codex_fast_gpt55_high` / `feedback_claude_host_reviews_codex` / `feedback_three_agent_parallel` / `feedback_deploy_default_sample` / `feedback_drawio_export_prefer_mcp` / `deploy_automigrate_lock_hang` / `deploy_isolated_frontend_next_public_buildarg` / `api_key_file_format` / `review_cli_tools` / `frontend_verify_skill` / `doc_creation_freeform_agent_goal_only`
- 工程纪律文档：`CLAUDE.md`（= `AGENTS.md`）、`docs/engineering/debugging.md`、`docs/engineering/docker.md`、`agentic/workflows/git.md`
- 经验复盘：`docs/lessons/debug-discipline-no-guessing.md`、`docs/adr/0016-unified-agent-harness.md` §十（零功能损失原则）
- 2026-06-03~04 会话新鲜教训：图卡片缩略图 / 预览修复（build 通过 ≠ 视觉正确、共享组件根本解 vs 调用点打补丁、mermaid DOM id 冲突、证据推翻初始假设）
