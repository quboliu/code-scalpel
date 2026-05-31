# 05 交付总结与闭环 —— Cody 全局智能体重设计

- **task-id**: 202605311021-cody-global-agent-redesign
- **分支**: feat/assistant-redesign（worktree，基于 main c6126a3）
- **规模**: 27 commit，41 文件，+3340/-607
- **状态**: ✅ 全量闭环，已就绪合并 main（工作区干净 + 真机验收通过 + 对 main 预演可干净合并，无冲突）

## 变更说明（按 commit）

### 里程碑一：核心形态 + 双模式 + 页面感知（9 commit）

| commit | 内容 |
| --- | --- |
| be1bbae | 设计落定（CONTEXT/ADR0009）+ 丝滑 spike 原型（motion 12.40） |
| 22e1c9a | S1：单一持久 Cody overlay 接入，替换 advisor widget/icon；form 形态机 inline/bar/panel/fullscreen |
| fa8206f | 栖木让开品牌字 + 改为认证后才挂载 |
| 1b59f6c | **双模式**：未登录公共客服(`/advisor/public/*`)+ 登录专属管家(`/advisor/chat`)（P 级，新匿名端点） |
| 881c13e | 栖木态去外壳框（裸鹦鹉） |
| d38fbbe | 吉祥物升级：鹦鹉抓着/站在手术刀上（呼应 Code Scalpel） |
| 2ac3bce | **页面感知 + 页面操作**：page_context 注入 + request_page_action 动作桥（白名单 navigate） |
| 3c6570c | 对话框交互三增强：空展开 / 收起回横框 / 可拖拽调大小 |
| 668c08c | 修复 bar/panel 残留 `relative` 覆盖 `fixed` 致脱离视口跑底部 |

### 里程碑二：动作集 + 并行 S2/S3/S4 + 全屏工作台 + 稳定性（18 commit）

| commit | 内容 |
| --- | --- |
| 30c92ed | 里程碑一闭环交付文档 |
| 3f359c1 | 修复跨页切换栖木鹦鹉从右往左滑动轨迹（shellWidth/Height 初值错） |
| 4ce7dd5 | 鹦鹉丰富有活力动作集（替代占位级 idle，ADR0009 待办） |
| 42ea629 | S5：删一次性 cody-spike 原型路由 |
| 702e646 | **S2** 全屏会话历史侧栏（仅 fullscreen+authed） |
| 593d5f8 / 99eae7f / 6890336 | **S3** 窄屏底部 sheet、**S4** 文案 i18n（git 并行 worktree + merge） |
| e3281be | 修复 S2 后面板消息区滚不动（section 漏 `flex flex-col`） |
| d792ddc | **后端**：DeepSeek/OAI client 加 http.Transport 超时，防 stale 连接挂死 |
| ec78924 | LLM 挂起/失败 UX：看门狗超时 + 空消息「无回复」+ 重试 |
| a24491b | 07 LLM 挂起 bug /diagnose 闭环文档 |
| a2631f8 | **全屏重设计为 ChatGPT 式聊天工作台**（侧栏 + 居中会话 + 底部 pill 输入 + 免责声明；保留磨砂/透明，设置可调；不引入图集/文档集入口，留空待项目自有功能） |
| ac3ef27 | 去冗余 Cody 品牌 + 全局移除消息头像（ChatGPT 式，思考直显 Thinking） |
| ed1da52 | 滚轮在 Cody 上不再穿透滚动后面页面（悬浮/全屏，/diagnose） |
| 43811ea | bar 态双击鹦鹉直接进全屏 |
| 42d8d1c | 全屏侧栏去掉用户名 + 头像（PL Platform Admin） |
| f89f71e | **实装对话 Copy**：兼容非安全上下文（execCommand fallback）+「已复制」反馈 |

## 能力清单

- 全局常驻 Cody（虎皮鹦鹉 + 手术刀吉祥物），四形态 inline/bar/panel/fullscreen，单一持久 shell 防残影（ADR0009）。
- 仿 ChatGPT Mac app 唤出：栖木出仓 → 居中横条 → 展开会话 → 全屏；spring 飞行 + 展翅 + 丰富 idle 动作集。
- 非模态半透明、可拖（记位置）、可缩放（记尺寸）、可收起回横条；`Ctrl+`` ` 切换、`Esc` 回收；bar 态双击鹦鹉进全屏。
- **全屏 ChatGPT 式工作台**：左会话历史侧栏 + 居中会话流 + 底部 pill 输入 + 免责声明；磨砂/透明保留且设置可调；feature-nav 区刻意留空待项目自有功能。
- 无头像、思考直显 Thinking；滚轮在 Cody 区域不穿透后面页面；对话 Copy 兼容 http 非安全上下文。
- **双模式**：未登录=公共客服（产品能力，无项目工具）；登录=专属管家（全工具）。
- **页面感知 + 操作**：感知当前页/模块/资源/动作，答当前页问题，带用户导航（同模块 tab + 跨模块）。

## 闭环验收（全部隔离栈 cody-verify 真机 + symptom 级，未碰主栈）

- 丝滑/形态/回收无残影、跨页无滑动轨迹：puppeteer 抓帧确认。
- 双模式：公共 `202 /advisor/public/chat` 真 LLM 产品回复；登录 `202 /advisor/chat` + list_projects 答 7 项目。
- 页面感知 Q&A + 页面导航：4/4（同模块 + 跨模块）。
- 交互增强：空展开 / 收起 / resize+持久 / 双击全屏 / 滚轮隔离 全部真机过。
- 全屏工作台：侧栏 + 居中 + 底部输入 + 免责声明布局核验；无冗余品牌/头像。
- Copy：非安全上下文点 Copy 出现「已复制」反馈（=execCommand fallback 成功）。
- 稳定性：后端 transport 超时 + 前端看门狗，修复「Thinking 卡死」（根因=连接池 stale，非 Cody 回归）。
- `go build ./...` / `tsc --noEmit` 均 exit 0。

## 协作与把关

- 后端（公共端点、页面动作工具、transport 超时）与 S3/S4 草稿由 **codex（xhigh / fast）** 实施；页面感知前端由 **subagent** 驱动；S2/S3/S4 用 **git 并行 worktree + merge**。
- Claude 作为主持者 **review codex 产出 + go build/tsc + 真机 symptom 验收**，并修复其遗漏（prompt 强化、GLOBAL_NAV 漏合并、前端构建静默失败、stray relative、section 漏 flex、双击被 drag 拦截、Copy 非安全上下文静默失效）。
- 教训沉淀：悬浮/fixed UI 验收必须用长页面 + 滚动 + 跨页 remount（已存记忆）。

## 后续（非阻塞，留待主分支合并后或下一里程碑）

- 页面操作 phase-2：in-page `click`/`custom` 动作（图谱页子视图切换等），目前仅 navigate。
- 全屏 feature-nav 区填充项目自有功能（非 ChatGPT 的图集/文档集，刻意留空）。
- 前端 e2e 回归 harness（断言 Cody 长页面 fixed/居中）尚缺；当前靠代码注释护栏 + puppeteer 手动。
- LLM 偶混淆相似模块名（文档集 vs Codesets），靠 label/description 缓解。

## 部署 / 合并 / 回滚

- 隔离验证栈 `docker compose -p cody-verify -f deployments/docker-compose.cody-verify.yml`（cody-* / .data-cody / 3300-8380-5633-9200，server 挂主仓 .api_key），`down` 即清，未碰主栈数据。
- **合并就绪**：feat/assistant-redesign 领先 main 27 commit；main 期间前进 21 commit（doc-workbench 线）；两侧交集 4 文件（package.json/lock、api.ts、i18n.tsx），`git merge-tree` + 实际 dry-run merge 均 **exit 0 无冲突**，可干净合并。
- 合并后需：常规重建主 server/frontend 镜像。后端公共端点 additive、登录链路零改动；回滚=回退本分支 27 commit。
