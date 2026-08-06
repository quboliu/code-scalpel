1. 当前的上传太慢了，才几兆就要好几秒。
2. 没有代码阅览页面。

## v1.2 文档与护栏增强

3. 把 `scripts/check-routes-drift.sh` 接入 CI（PR 触发）。
4. 增强 check-routes-drift：扫 `page.tsx` 内 `redirect(` / `router.replace(`
   自动判断 alive vs redirect 状态，与文档状态列比对。
5. API 路由清单自动化：从 `pkg/api/router.go` 反推，避免 README 手抄漂移。
6. 考虑 Next.js parallel route `@slot` 或 intercepted route 时，更新脚本规范
   化逻辑。
7. README 与 access-pages 信息重叠（codeset 子页面列表）：考虑 README 完全
   移除明细，全部交由 access-pages。

## sync-agentic Phase 3+（task 202605250459 推延项）

8. **Plugin 同步**：各工具 plugin schema 完全异构（Claude 的 hooks.json + skills 结构、
   OpenCode 的 `.opencode/plugins/` 自定结构、Antigravity 的 "skill/hook/subagent
   all-in-plugin" 打包）。机械同步不可行，需要 LLM 重度介入做语义转写或 wrapper 生成。
   等真出现"跨工具共享 plugin"需求再立项。
9. **sync-agentic pre-commit hook**：自动在每次 commit 前跑 `sync.py --dry-run` 
   预警；冲突时 commit 拒绝。当前手动触发起步，未来防漂移。
10. ~~**sync-agentic 写操作 no-op 检测**~~：✅ 已完成（task `202605250520-sync-agentic-noop-detection`）。重构 Codex config 写入为 main 统一 commit + 全局 write_if_changed helper，第 2 次后零写入。
11. **Antigravity plugin 体系跟进**：Antigravity 把 hook / subagent 都打包为
    plugin；等 Antigravity plugin schema 文档稳定后补 Antigravity 端的 hook 投射。

## 框架路由合成（route synthesizer）follow-up

> 背景：route synthesizer 识别 Web 框架路由声明（`@GetMapping` / `@app.get` /
> `app.get` 等），emit route→handler 的 `REFERENCES` 边（带 `route_method` /
> `route_path` / `cpg_inferred` properties）。已完成：Phase 1 Python FastAPI
> （task `202605280225-v14-3-route-synthesizer`，生产 1233 条边）、Phase 2 Java
> Spring（task `202605280730-route-synth-phase2-java`，代码完成 + fixture 验证 8
> 条边，但生产样例 spring-core 无路由故不可见）。

12. **seed petclinic 让 Java Spring 路由在生产可见**（建议优先，成本低、兑现已完成的
    Phase 2 价值）：
    - **现状**：Phase 2 的 Spring 路由识别代码已 land 且 fixture 验证通过（8 条
      route 边，含类级 `@RequestMapping` + 方法级 `@GetMapping` path 拼接、多
      method 展开）。但生产默认 Java 样例是 **spring-core**（Spring 核心工具库，
      **无任何 Web 控制器 / `@*Mapping`**），所以生产图谱 route 边恒为 0（已实测
      确认 spring-core 重分析 14 类边 / 0 spring.route 边，路由代码对无路由项目
      正确 no-op）。
    - **目标**：把 `spring-petclinic`（Spring 官方经典 MVC demo，有
      `OwnerController` / `PetController` / `VisitController` 等真实
      `@GetMapping`/`@PostMapping` 控制器）作为 Java 样例（替换或新增），让生产
      图谱真实展示 Java route→handler 边。仓库已有源码
      `internal/bootstrap/assets/spring-petclinic-main.zip`（47 个 .java，含路由）。
    - **blocker**：v1.3.1 起 Java 分析只吃 **bytecode (.class)**，petclinic 是
      **源码**，需先 Maven 编译成 .class 再打包 seed（参照 spring-core 的预解包
      .class 树做法）。codex 已试，但**离线环境 Maven 下不到
      `spring-boot-starter-parent` 等依赖编译失败**。→ 需要联网 Maven 环境编译
      petclinic（或在有网机器编译好 .class 树后入库），再仿
      `internal/bootstrap/seed_java_codeset.go` 的 embed + seed 流程接入。
    - **验收**：seed 后 petclinic 生产 Neo4j 出真实 Spring route 边（如
      `GET /owners/{ownerId} -> showOwner`），前端图谱可见。

13. **route synthesizer Phase 3：TypeScript Express / NestJS**（独立新增能力）：
    - **范围**：把路由识别扩到 TS 框架——Express（`app.get('/x', handler)` 链式
      注册）、NestJS（`@Controller('users')` + 方法 `@Get()`/`@Post()` 装饰器，
      与 Spring 模式相近）。
    - **实施**：扩展 **worker-ts**（走 TS Compiler API，非 Joern / 非 SootUp），
      识别上述模式，emit route→handler `REFERENCES` 边，properties 命名与 Phase
      1/2 保持一致（`route_method` / `route_path` / `cpg_inferred=express.route`
      或 `nestjs.route`）。
    - **样例 blocker**：生产默认 TS 样例是 **zod**（校验库，**无路由**），无法验证。
      需引入一个带路由的真实 TS 样例（一个 Express 应用或 NestJS 应用），参照
      `seed_*_codeset.go` 接入。
    - **验收**：真实 Express/NestJS 源码经 worker-ts 出 route→handler 边，本地真实
      验证（参照 Phase 1 的 `verify-fastapi-routes.go` 思路）+ 生产 Neo4j 可见。
    - **注**：与 #12 相互独立；#12 是"让已做的 Java 路由可见"，本项是"再做一门语言"。
