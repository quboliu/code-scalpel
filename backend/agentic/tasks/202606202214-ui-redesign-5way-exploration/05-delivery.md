# 05 交付总结（进行中 / 未闭环）

## 已完成（基础设施，主持 agent）

- 后端 seed 开关 `CS_DEMO_SEED_LANGS`（`cmd/server/main.go`，默认 off 不影响主栈）。
- 隔离 Go-only 后端栈 `deployments/docker-compose.csui.yml`（project=csui，全 `csui-*`，named volume，偏移端口，server tag `:csui`）。已起、全 healthy、Go-only（1 个 prometheus 项目）、CORS 放行 :3010-3014 验证通过。server @ `:8085`。
- 5 个 worktree：`feat/ui-redesign-{hf,linear,vercel,notion,github}` @ `../feat/`。
- 共享规约 `AGENT-BRIEF.md`。

## 执行计划（分批串行，降机器负载）

- 第一批（并行 3）：HF(3010) / Linear(3011) / Vercel(3012)。
- 第二批（并行 2）：Notion(3013) / GitHub(3014)，待第一批完成后起。

## 待办

- [ ] 第一批 3 agent 完成 + 自验。
- [ ] 第二批 2 agent 完成 + 自验。
- [ ] 主持 agent 汇总 5 份访问地址 + 截图，交用户横向验收挑选。
- [ ] 用户选定后：清理未选方案的 worktree / 容器 / 镜像（验收后即焚）。

## 访问地址（就绪后填）

- HF: http://localhost:3010
- Linear: http://localhost:3011
- Vercel: http://localhost:3012
- Notion: http://localhost:3013
- GitHub: http://localhost:3014
