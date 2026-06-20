# 03 方案设计

## 文档信息

- Task ID: 202606201505-ts-package-ownership
- 日期: 2026-06-20

## 1. 设计目标

- TS 每个源文件归到「按相对源根目录推导」的真实 package（多 package），对齐 Go/Java 的
  「package = 目录」约定。
- 外部依赖 / 编译器 lib 文件（`node_modules/**`、源根外 `.d.ts`）不产出项目 FILE 节点、不进任何
  项目 package，对齐 Go「外部依赖无 FILE 节点 + 调用图过滤外部」。
- 通用算法，无项目专属硬编码。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 采用 |
| --- | --- | --- | --- | --- |
| A 改 Node worker（index.ts）按目录归包 + 排除外部 | 直击根因（归属逻辑所在） | 一劳永逸、对齐 Go/Java、下游零改 | 需 Node 工具链验证 | ✅ |
| B 在 Go 下游加 node_modules 过滤 + 重派包 | Go 侧可单测 | 治标 | 违反「禁 workaround/根本解」铁律；单 package 仍无法通用拆分；可能伤 Go | ❌ |
| C 仅删外部泄漏、保留单 package | 改动小 | 仍丢 monorepo 多包结构（symptom 一半未解） | 未直击根因 A | ❌ |

## 3. 最终方案（方案 A）

### 3.1 包归属：按目录派包（决策）

- 文件的 package key = `path.posix.dirname(relativePath(sourceRoot, file))`；根目录文件
  （dirname 为 `.`）归入「根包」，根包 qualifiedName = `basename(sourceRoot)`。
- 每个不同 package key 懒创建一个 `NODE_TYPE_PACKAGE` 节点：
  - `id = package:${stableKey(qualified)}`；`qualifiedName = key`（根包用 root name）；
    `name = posix.basename(key)`；`properties.package = qualified`。
- 文件节点连 `package(of its dir) → file EDGE_TYPE_CONTAINS`；FILE 节点带 `properties.package`
  （对齐 Java fileNode）。
- 移除构造器里「单一根 package」的预创建与 `this.packageId` 字段，改为 `packageIds: Map<key,id>`。

> 选「目录」而非「最近 package.json」：下游 `buildCardsUaPackageGroups` 本就按文件目录分组
> （`path.Dir(filePath)`），目录粒度与下游、与 Go（包=目录）完全一致；package.json 粒度会和下游
> 目录分组错位。

### 3.2 外部 / 编译器文件排除（决策）

- 新增判定 `isProjectSourceFile(file)`：`!isDeclarationFile && isUnderRoot(file, root) &&
  !isExternalPath(file)`；`isExternalPath` = 路径含 `/node_modules/` 段。
- `emit()` 主过滤改用 `isProjectSourceFile`（在原 `!isDeclarationFile && isUnderRoot` 基础上加
  node_modules 排除，堵住 tsconfig 把 node_modules `.ts` 拉进来的口子）。
- 调用目标解析 `resolvedCallTarget()`：仅当解析到的函数声明位于「项目源文件」时才
  `addFunctionLikeDeclaration()` 物化为项目函数节点；否则丢弃（返回 undefined）。这是编译器 lib
  `.d.ts` 泄漏的唯一入口，从源头堵死。对齐 Go `shouldFilterPkg` 过滤外部调用目标。
- 既有 external 处理保持：`externalPackage()`（import 外部包，无 FILE）、`externalType()`
  （未解析类型，external 标记，无 FILE）不变——它们本就正确。

### 3.3 文件节点登记统一（实现）

- 抽出 `ensureFileNode(file)`：map 命中即返回；否则按 §3.1 派目录包 + 建 FILE + CONTAINS。
  `registerFile()` 负责行数统计后委托它；`fileId()` 直接委托它。删除原 `fileId()` 里「外部
  `.d.ts` 懒注册为 provenance=external 并挂唯一 package」的旁路（外部已在 §3.2 源头排除）。

## 4. 变更点

- 仅 `deployments/docker/worker-ts/index.ts`（worker 归属逻辑）。
- 新增测试：
  - `deployments/docker/worker-ts/test/package-ownership.test.js`：对真实 worker 跑合成
    monorepo + node_modules 引用 fixture，断言「多 package / 文件归对目录 / 无 node_modules FILE」。
  - `deployments/docker/worker-ts/package.json` test 脚本串接该用例。
  - `pkg/analyzer/typescript/analyzer_ownership_test.go`：Go 侧驱动真实 worker subprocess 的
    集成测试，**fail-closed** 门禁（无 node/worker 时 `t.Skip` 并打印原因；`CS_TS_WORKER_E2E=1`
    强制时 `t.Fatal`）。

## 5. 接口/数据结构变更

- 无 proto / DB / HTTP 变更。仅 `AnalysisResult` 内容形状变化：PACKAGE 由 1 个变多个；外部
  `.d.ts` 不再作为 FILE 出现。节点/边类型集合不变，向后兼容下游 schema。

## 6. 兼容性与回滚

- 兼容性：下游 `code_graph_builder` 从 CONTAINS 边重建层级，多 package 是它本就期望的输入
  （单 package 是退化输入）。Neo4j/Cards schema 不变。
- 回滚：`git revert` 本 commit 即恢复旧 worker 行为；因仅改 worker 产物形状、无 schema/DB 迁移，
  回滚无数据兼容问题。重分析后图谱即回到旧形态。

## 7. 验证方案

- 真实 worker 构建（临时 outDir，不污染 repo）+ 跑 fixture 断言归属。
- `go build ./...`、`go test ./pkg/analyzer/typescript/...`、gofmt、go vet。

## 8. 高风险（P 级）附加

- 风险评估：分析输出契约变更，影响所有 TS 项目的结构图分组；调用图可能少量减少指向编译器 lib 的
  噪声 CALLS 边。Go/Java/其它语言产物不受影响（仅改 TS worker）。
- 回滚方案：见 §6，单 commit revert，无迁移。
- 灰度/分批：worker 镜像独立发布；可先在隔离栈重分析 zod + 一个 Go 项目对账，再滚动到主栈。
- 监控观察点：重分析后核对 TS 项目 PACKAGE 节点数 > 1、无 `file_path` 含 `node_modules` 的 FILE、
  结构图分组路径不含 `typescript/lib`；对比 Go 项目分组保持不变（回归无伤）。
