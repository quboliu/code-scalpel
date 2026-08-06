# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Read GOAL.md / CONTEXT.md（词条区段 sed/grep） | 读基石文档与范式相关 canonical 定义 | 成功 |
| 2 | grep 范式/paradigm 于 backend internal/pkg 与 frontend src | 盘点三套范式现状足迹 | 成功：diagramparadigm 域、document_templates、前端 diagramParadigms.ts 等 |
| 3 | cat internal/models/lexicon_term.go | 确认 lexicon 为词条字典结构 | 成功 |
| 4 | grep 架构范式/执行底座/评估镜头 于 docs、agentic | 确认架构范式 0 实现；引用 202606060044 审计 | 成功：审计明言「架构范式完全空白」 |
| 5 | Edit GOAL.md ×4 | 新增设计原则七、能力三补一等公民段、原则三补架构范式、六条→七条 | 成功 |
| 6 | Edit CONTEXT.md ×10+ | grill 决议逐条落词表：双链模型簇、Lexicon/Profile 边界、范式契约、落地形态、指导性参照 | 成功 |
| 7 | Skill grill-with-docs | 与用户逐题对齐范式重做设计 | 成功：十条决议 |
| 8 | date / ls docs/adr / git status / git log origin/main..main | 取任务时间戳、ADR 序号 0033、确认工作树仅 GOAL/CONTEXT 改动、无未推送提交 | 成功（首次误在 workspace 根执行 git 报 not a repo，改绝对路径后成功） |
| 9 | mkdir agentic/tasks/202607142230-paradigm-bilink-redesign | 立任务目录 | 成功 |
| 10 | Write 01/02/03/05/commands + docs/adr/0033 | 产出任务文档与 ADR | 成功 |
| 11 | git add（限定范围）+ commit + push | 提交设计定案（GOAL/CONTEXT/ADR/任务文档） | 成功：main c0710f0 |
| 12 | Skill prototype + artifact-design；Write ui-prototype.html；Artifact 发布 | UI/UX 先行：六屏走查原型（灵魂面板/双选用器各 3 结构变体），发布为私有 Artifact 供远程评审 | 成功：https://claude.ai/code/artifact/b824dbc8-8b92-4be5-82aa-f3cd729335b1 |
| 13 | 读 top-navbar.tsx / tailwind.config.js / globals.css / zh.json；重写 ui-prototype.html；Artifact 同址重发 | 用户否决 v1 通用壳；按正式前端复刻壳（TopNavbar/HF 亮色 token/Source Sans Pro/full-bleed/Cody 球） | 成功：main da105de |
| 14 | Edit 03-design §6.1/§6.3 + 05-delivery | 用户放行后回写变体裁决：灵魂面板=灵魂条、双选用器=Composer-first | 成功 |
| 15 | git worktree add + codex exec（gpt-5.6-sol ultra，后台）| S1 后端骨架（三表+AutoMigrate+/api/paradigms 域+authz 门注册+OpenAPI+测试+gate）派 codex 实施，Claude 验收 | 成功：本 worktree 完成 S1 后端闭环，`make gate` 全绿 |
| 16 | Read 03-design / CONTEXT 范式词表 / diagram_template / diagramparadigm / router / authz gate / migrate / OpenAPI / testing 规则 | S1 实施前完整确认定案、现行分层、迁移与门禁 | 成功；确认不运行 Docker，并补出 ledger 化 AutoMigrate 的升级库步骤 |
| 17 | `go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` | 建立授权路由门基线 | 失败：默认 `/home/quboliu/.cache/go-build` 不可写 |
| 18 | `GOCACHE=/tmp/codex-go-build-cache go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` | 使用可写缓存重跑授权路由门基线 | 成功：PASS，`ok .../pkg/api 0.086s` |
| 19 | `python3 -c "import yaml; yaml.safe_load(open('api/openapi.yaml', encoding='utf-8'))"` / `bash scripts/check-openapi-drift.sh` | 建立 OpenAPI YAML 与漂移门基线 | 成功：5 paths / floor 5 / registered 260 |
| 20 | `python3 -m openapi_spec_validator api/openapi.yaml` | 建立 OpenAPI 语义校验基线 | 失败：本机未安装 `openapi_spec_validator`；CI 会安装，本次以 YAML parse + gate 并在可用时重跑 |
| 21 | Collaboration 子任务（模型/迁移、paradigm 域、OpenAPI）+ `apply_patch` | 并行落三表、分层 API、测试与契约，主 agent 统一审查整合 | 成功；全部子任务未 commit、未运行 Docker |
| 22 | `GOCACHE=/tmp/code-scalpel-gocache go test ./internal/models ./internal/migrate` | 首轮验证模型与 0134 迁移 | 首轮部分失败：SQLite 不支持 PostgreSQL `DEFAULT gen_random_uuid()` 从零建表；改为预建 UUID 主键的存量表后验证幂等补列/索引 |
| 23 | `GOCACHE=/tmp/code-scalpel-gocache go test ./internal/models ./internal/migrate` | 重跑模型精确列/enum/索引与迁移测试 | 成功：两包 PASS |
| 24 | `GOCACHE=/tmp/code-scalpel-gocache go test ./pkg/api/paradigm -count=1 -v` | 验证 CRUD、过滤、版本、双链、owner 隔离、级联删除与输入边界 | 成功：6 组行为测试全部 PASS |
| 25 | `go vet ./pkg/api/paradigm ./internal/models ./internal/migrate ./pkg/api` / `golangci-lint run` | 定向静态检查 | 成功：PASS，0 issues |
| 26 | `go test -race ./pkg/api/paradigm ./internal/models ./internal/migrate -count=1` | 新切片竞态回归 | 成功：三包 PASS |
| 27 | `go test ./pkg/api -run '^TestAuthzRouteGate$' -count=1 -v` / `bash scripts/check-openapi-drift.sh` / 严格 YAML 唯一键+$ref 检查 / `git diff --check` | 验证 333 路由安全地板、OpenAPI 契约与差异卫生 | 成功：authz PASS；11 paths / floor 11 / registered 266；YAML 94 refs 有效；diff 无空白错误 |
| 28 | Write `rollback.sql` | 按 P 级要求提供三表顺序回滚与 0134 ledger 撤销脚本 | 成功：仅落脚本，未执行破坏性回滚 |
| 29 | `GOCACHE=/tmp/code-scalpel-gocache GOLANGCI_LINT_CACHE=/tmp/code-scalpel-golangci-cache make gate` | 执行提交前唯一后端本地质量门 | 成功：全绿；vet / lint 0 issues / 三二进制构建 / 全量单测均通过；总覆盖率 46.2% > floor 45% |
| 30 | `git add <模型/迁移文件> && git commit ...` | 执行第一批模型/迁移提交 | 失败：无法在 workspace 外的只读 Git worktree 元数据目录创建 `index.lock`；未产生暂存或提交 |
| 31 | `cat .git` / `git rev-parse --git-dir --show-toplevel` / `git status` / `git diff --cached --name-only` | 核对 commit 失败根因与工作树完整性 | 成功：Git dir 指向 `code-scalpel/.git/worktrees/code-scalpel-paradigm-s1`；暂存区为空，所有改动仍完整保留在工作树；未 push |
| 32 | OpenAPI 严格唯一键/$ref 解析 + `bash scripts/check-openapi-drift.sh` + `git diff --check` | 交付文档回填后的最终静态复核 | 成功：94 refs；11 paths / floor 11 / registered 266；差异无空白错误 |
| 16 | make gate（Claude 独立重跑）+ 三批 git commit + ff merge + push | S1 验收：不信 codex 自报亲验 gate；分批入库合 main | 成功：46.2%≥45%，main 6c7cfc7 |
| 17 | docker compose build/up server + docker logs | 部署 S1 到主栈，确认 0134 迁移落库 | 成功：applied 156ms，Server listening |
| 18 | bash s1-smoke.sh（边缘 :8000，临时账号） | 症状级冒烟 10 项全回路（CRUD/版本/双链/409/400/越权404/级联删） | 10/10 全过；首轮修正脚本侧 display_name 与 {items,total} 解析 |
| 33 | `git status` / `git diff` / `sed` / `rg` 读 01–05、testing/git 纪律、Router、文档/图集创建路径、CompletionProvider 与迁移先例 | 恢复 S2a 上下文、核对修订后裁决并建立实施证据 | 成功；确认初始工作树干净、共享 jobs 不可复用、本次不用 Docker/live |
| 34 | Collaboration 并行子任务（模型/迁移、API/OpenAPI、创建 hooks/Router） | 并行实施三个可独立子切片，主 agent 统一审查整合 | 成功；子任务均未 commit/push、未碰 Docker |
| 35 | `apply_patch` 增补 01/02、新增 `pkg/paradigmextraction` Queue/Extractor/Dispatcher 与 fake provider 测试 | 依 03 §十二实施严格解析、事务落库、去重/重试/backfill 与生命周期 | 成功 |
| 36 | `gofmt` + `go test ./pkg/paradigmextraction -count=1 -v` | 首轮抽取管道行为验证 | 成功；全部顶层测试通过 |
| 37 | `go test ./pkg/paradigmextraction -coverprofile=...` / `go tool cover -func=...` | 检查新包覆盖面 | 首次 `go tool cover` 因默认 Go cache 只读失败；指定 `/tmp` GOCACHE 后成功，当时总覆盖率 72.6% |
| 38 | `go test ./internal/models ./internal/migrate ./pkg/paradigmextraction ./pkg/api/paradigm ./pkg/api/diagramset ./pkg/api/doccollection ./pkg/api/doccreation ./pkg/api -count=1` | 迁移、管道、API、创建双路与 Router 联合回归 | 成功；全包 PASS |
| 39 | `go test -race ./pkg/paradigmextraction ./pkg/api/paradigm -count=1` + `go test -tags integration -run '^$' ./internal/migrate` + OpenAPI parse/drift + `git diff --check` | 竞态、integration-tag 编译、契约与差异卫生 | 成功；race PASS；integration 编译 PASS；11 paths / floor 11 / registered 266 |
| 40 | Collaboration 独立只读 review | 对照 03 §十二复核并发 lease、范式归属与错误脱敏 | 发现并修复：批量预占无 heartbeat、手工链 system 范式可被误覆盖、provider 原始错误可进日志 |
| 41 | `apply_patch` 修正 dispatcher 逐条 claim、自动范式限 `auto` 链、日志分类；新增针对性回归 | 收紧多副本 lease、跨资产 system 范式归属与敏感错误面 | 成功 |
| 42 | `go test ./pkg/paradigmextraction -count=1 -v` + 联合聚焦回归 + `go test -race ./pkg/paradigmextraction` | 验证 review 修正及无回归 | 成功；新包全测试 PASS，race PASS，联合包 PASS |
| 43 | `GOCACHE=/tmp/... GOLANGCI_LINT_CACHE=/tmp/... make gate` | 首次执行唯一后端本地质量门 | 环境失败：版本/命名/OpenAPI/vet/lint 0 issues/三二进制已通过；全量覆盖测试因 `/tmp` 仅剩 254 MB 报 `no space left on device` |
| 44 | `df` / `du` / `stat` 巡检 `/tmp` | 证实 gate 失败根因并区分本轮临时缓存 | 成功；确认本轮多个 Go cache 占用约 4.3 GB，均属当前 agent 且为同一用户 |
| 45 | 精确删除本轮 `/tmp` Go/lint cache；创建任务目录 `.gate-tmp` | 只回收本轮临时产物，把重跑的 GOCACHE/GOTMPDIR 隔离到大容量 workspace 文件系统 | 成功；`/tmp` 可用空间 254 MB → 4.5 GB；未碰 Docker/数据卷/仓库数据 |
| 46 | 以任务临时 GOCACHE/GOLANGCI_LINT_CACHE/GOTMPDIR/TMPDIR 重跑 `make gate` | 完整重跑质量门，排除 tmpfs 容量干扰 | 成功：全绿；lint 0 issues；三二进制通过；全量测试通过；总覆盖率 46.6% ≥ floor 45% |
| 47 | `find agentic/tasks/.../.gate-tmp -depth -delete` + `git status` | 清除 gate 临时缓存并确认不会进入提交 | 成功；工作树仅剩预期源码、契约与任务文档变更 |
| 48 | `git add <模型/迁移第一批> && git commit ...` | 按用户要求开始四批本地提交，不 push | 失败：无法在只读 `code-scalpel/.git/worktrees/code-scalpel-paradigm-s2` 创建 `index.lock`；未进入 commit |
| 49 | `cat .git` / `git rev-parse --git-dir --git-common-dir --show-toplevel` / `git diff --cached --name-only` / `git status` | 核对 Git 阻塞根因与工作树/暂存区完整性 | 成功：Git dir 与 common dir 均在沙箱只读路径；暂存区为空；变更完整；未 commit/push |
| 50 | `apply_patch` 只追加 04/05/commands 的 S2a 验证、交付与 Git 阻塞分节；`update_plan`；`git diff --check` / 暂存区与文件清单复核 | 完成闭环文档、如实标记唯一阻塞并做最终卫生检查 | 成功；04/05 未重写旧内容；差异无空白错误；暂存区为空；无 commit/push |
| 19 | codex exec ×2（S2a，中途因 jobs 表冲突停手请裁）+ Claude 裁决独立表 | S2a 实施与设计回环 | 成功 |
| 20 | make gate（独立+钩子）+ 四批 commit + ff merge + push | S2a 验收入库；披露：一次 gate|tail 假绿被钩子拦下、并发 gate 快照踩踏假败，均已纠正流程 | 成功 |
| 21 | docker build/up ×3 + psql 取证 | 部署 0135；验收抓出毒资产无限重试成本泄漏 → MaxAttempts=5 修复部署 | 成功 |
| 22 | npm run test:st:smoke（前端仓，真实栈） | doccreation 热路径门禁 | exit 0（3 passed+1 flaky 重试过） |
| 23 | DELETE pending ×2 + CS_PARADIGM_BACKFILL_DISABLED 开关 + 部署 | 用户成本裁决落地：抽样验证即止（累计 500 系统范式），关存量守护 | 成功：backfill_disabled=true |
| 24 | bash s2-smoke.sh（干净队列） | S2a 最终症状级冒烟 | 7/7 全过，范式 19s 出现 |
| 25 | codex exec（S2b 前端，中途 tmpfs 满 ENOSPC 崩溃但成果无损）+ 清缓存 | S2b 实施；教训：长任务输出改落磁盘目录 | 成功恢复 |
| 26 | npm run gate ×2 + 五批 commit + ff merge + push + docker 部署 frontend（服务名 frontend，rm 旧容器重建） | S2b 验收入库部署；edge 路由归属核查（v2 容器不在用户路径） | 成功 |
| 27 | frontend-verify（真实登录表单+puppeteer，NODE_PATH 兜底 puppeteer-core） | 症状级截图验收 7/8 ✅，console 0 error；发现空草稿即入队的体验/成本改进项 | 成功 |
| 51 | Read 03 §15.2、CONTEXT.md、`pkg/api/paradigm`、`pkg/paradigmreference`、`pkg/paradigmextraction`、测试入口 | 核对 S5a 唯一范围、owner 校验/CompletionProvider/五分节先例与现有任务状态 | 成功；未发现需要扩大范围的冲突 |
| 52 | `apply_patch`：S5a DTO / drafting service / repository source loader / Create 事务 / handler / Router 注入 | 落手创与融合草稿、资产正文读取、LLM fail-closed、Create origin+批量链 | 成功；未启动 Docker、未写 LLM 凭证 |
| 53 | `gofmt` + `go test ./pkg/api/paradigm ./pkg/api -run TestNonExistent` | 编译新 DTO、repository、router 注入 | 成功 |
| 54 | `apply_patch`：S5a 单测与 SQLite 最小 DDL | 覆盖源/intent/画像/越权/engine/503/严格解析/融合/事务/拒绝枚举 | 成功 |
| 55 | `go test ./pkg/api/paradigm -count=1 -v` | 执行范式域全量单测 | 成功：S5a 新增 7 组行为测试与既有测试全过 |
| 56 | `apply_patch`：OpenAPI、coverage floor、authz manifest | 同步两条草稿路由、Create 扩展 schema 和 owner 分类 | 成功：floor 19 → 21 |
| 57 | `go test ./pkg/api/paradigm ./pkg/api` + YAML parse + OpenAPI drift + authz gate | API、契约和授权门联合回归 | 成功：21 paths / registered 268，authz PASS |
| 58 | `go vet`、`golangci-lint run`、`go test -race ./pkg/api/paradigm ./pkg/api`、`git diff --check` | 定向静态、竞态与差异卫生检查 | 成功：lint 0 issues，race PASS，无空白错误 |
| 59 | `make gate`（指定未创建的 `/tmp/code-scalpel-s5a-*`） | 首次完整本地质量门 | 失败：临时目录不存在，`go vet` 前 fail-closed；非产品缺陷 |
| 60 | `mkdir -p /tmp/code-scalpel-s5a-*` + 串行 `make gate`（无管道） | 以隔离可写缓存重跑唯一后端质量门 | 成功：版本同步、命名冻结、OpenAPI、vet、lint 0 issues、构建、全量覆盖测试全绿 |
| 61 | `apply_patch`：04/05 S5a 分节与本命令账 | 只增补验证、交付、边界和提交计划 | 成功 |
| 62 | `gofmt` + `go test ./pkg/api/paradigm -count=1` + `git diff --check` | 交付前最终格式、范式域回归与差异卫生 | 成功 |
| 63 | `git add`（草稿端点首批范围） | 按要求开始三批本地提交 | 失败：sandbox 外 Git worktree metadata 只读，无法创建 `index.lock`；暂存区/commit/push 均未产生 |
| 64 | 串行 `make gate`（无管道，最终代码整理后） | 最终完整后端质量门与覆盖率棘轮 | 成功：全阶段 PASS；总覆盖率 47.7% ≥ 45% floor |
| 65 | `sed` / `rg` 读取 03 §16、S2a queue/extractor、Space 发布、project/worker/events | S3a 恢复前核对三项已裁决事实与真实接口 | 成功：codeset=Project、owner 可由 project 行派生、analysis.completed 可订阅；唯一未决落地形态已由用户裁决为 Space Markdown |
| 66 | `apply_patch`：新增 `pkg/codesetreverse`、范式系统内部入口、队列 codeset 分流、analysis.completed subscriber、API/worker 装配 | 实施 S3a 八件套两跳管道与默认关闭的 codeset backfill | 成功；未改公开 Create 的 system/auto 拒绝面，未启动 Docker/live |
| 67 | `go test ./pkg/codesetreverse ./pkg/paradigmextraction ./pkg/api/paradigm ./pkg/api ./cmd/worker` | 首轮 S3a 定向编译与行为回归 | 环境失败：默认 Go build cache 只读；未进入代码测试 |
| 68 | `GOCACHE=/tmp/code-scalpel-go-cache go test ./pkg/codesetreverse ./pkg/paradigmextraction ./pkg/api/paradigm ./pkg/api ./cmd/worker` | 使用隔离可写缓存重跑并修复编译/既有断言 | 成功：五包 PASS；覆盖八件套 fail-closed/幂等、事件入队、内部 system+auto 写入、Router 与 worker 装配 |
| 69 | `gofmt` + `git diff --check` | S3a 格式与差异卫生检查 | 成功：无格式或空白错误 |
| 70 | 隔离缓存下完整 `make gate`（完整输出落 `/tmp/code-scalpel-s3a-gate*.log`，不使用管道） | 执行唯一后端质量门 | 首轮仅 `pkg/sandbox.TestSubprocessRunnerForkbombProcessGroupCleanup` 受机器资源限制 flaky；隔离单测 PASS 后第二轮完整 gate exit 0，覆盖率 47.8% ≥ 45% |
| 71 | `git add` + `git commit`（首批：codesetreverse 与 paradigm 内部入口） | 按要求执行分批本地提交且不 push | 失败：Git dir 位于沙箱外只读路径，无法创建 `index.lock`；随后核对暂存区为空，未产生 commit/push |
