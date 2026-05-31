# 05 交付总结与闭环 —— Cody 全局智能体重设计（里程碑）

- **task-id**: 202605311021-cody-global-agent-redesign
- **分支**: feat/assistant-redesign（worktree，基于 main c6126a3）
- **规模**: 9 commit，37 文件，+2655/-464
- **状态**: 里程碑闭环（核心全部 code-complete + 真机验收 + commit；未 push/merge）

## 变更说明（按 commit）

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

## 能力清单

- 全局常驻 Cody（虎皮鹦鹉 + 手术刀吉祥物），四形态 inline/bar/panel/fullscreen，单一持久 shell 防残影（ADR0009）。
- 仿 ChatGPT Mac app 唤出：栖木出仓 → 居中横条 → 展开会话 → 全屏；spring 飞行 + 展翅 + idle 微动作。
- 非模态半透明、可拖（记位置）、可缩放（记尺寸）、可收起回横条；`Ctrl+`` ` 切换、`Esc` 回收。
- **双模式**：未登录=公共客服（产品能力，无项目工具）；登录=专属管家（全工具）。
- **页面感知 + 操作**：感知当前页/模块/资源/动作，答当前页问题，带用户导航（同模块 tab + 跨模块）。

## 闭环验收（全部隔离栈 cody-verify 真机 + symptom 级，未碰主栈）

- 丝滑/形态/回收无残影：puppeteer 抓帧确认。
- 双模式：公共 `202 /advisor/public/chat` 真 LLM 产品回复；登录 `202 /advisor/chat` + list_projects 答 7 项目。
- 页面感知 Q&A + 页面导航：4/4（同模块 + 跨模块）。
- 交互三增强：空展开/收起/resize+持久 4/4。
- 定位 bug：诊断并修复 bar 飞底部（stray relative），回归 4/4。
- `go build ./...` / `tsc --noEmit` 均 exit 0。

## 协作与把关

- 后端（公共端点、页面动作工具）由 **codex（gpt-5.3-codex-spark, xhigh）** 实施；页面感知前端由 **subagent** 驱动；Claude 作为主持者 **review codex 产出 + go build/tsc + 真机验收**，并修复其遗漏（prompt 强化、GLOBAL_NAV 漏合并、前端构建静默失败、stray relative）。

## 未完成 / 后续（非阻塞）

- S2 全屏会话历史侧栏；S3 窄屏底部 sheet；S4 新文案 i18n(en/zh)；S5 删一次性 `cody-spike` 路由。
- 页面操作 phase-2：in-page `click`/`custom` 动作（图谱页子视图切换等），目前仅 navigate。
- 鹦鹉「丰富有活力动作集」：派 codex 专门设计（ADR0009 待办 2，当前为占位级 idle）。
- 前端 e2e 回归 harness（断言 Cody 在长页面 fixed/居中）尚缺；当前靠代码注释护栏。
- LLM 偶混淆相似模块名（文档集 vs Codesets），靠 label/description 缓解。

## 部署 / 回滚

- 隔离验证栈 `docker compose -p cody-verify -f deployments/docker-compose.cody-verify.yml`（cody-* / .data-cody / 3300-8380-5633-9200，server 挂主仓 .api_key），`down` 即清。
- 上主栈前需：合并 feat/assistant-redesign → main，常规重建主 server/frontend 镜像。回滚=回退本分支 9 commit（后端公共端点 additive，登录链路零改动）。
