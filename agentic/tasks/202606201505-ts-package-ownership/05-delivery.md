# 05 交付总结与闭环

## 文档信息

- Task ID: 202606201505-ts-package-ownership
- 日期: 2026-06-20
- 状态: 已闭环（代码 + 测试 + 验证落地；live 重分析验收待主持方执行）

## 1. 任务目标

修复 TypeScript 分析器包归属错乱：zod 经分析后 345 个文件全归一个 package、该 package 路径解析到
`.../node_modules/typescript/lib`，且编译器自身 `.d.ts` 混进项目文件集。

## 2. 关键纠偏（grounding 结论）

包归属逻辑 **不在** `pkg/analyzer/typescript/analyzer.go`（它只是 subprocess 外壳），而在 Node
worker 源码 `deployments/docker/worker-ts/index.ts`。修复落在真正的根因处。

## 3. 根因（贴代码）

- **根因 A 单一扁平 package**：`index.ts` 构造器只建一个 `this.packageId = basename(sourceRoot)`，
  `registerFile()` 把每个文件都连到这唯一 package（`this.addEdge(this.packageId, id, CONTAINS)`）。
  无任何按目录/包的归属 → 345 文件塌缩成一个 package，zod 子包丢失。
- **根因 B 编译器 lib 泄漏**：`resolvedCallTarget()` 用 type checker 解析调用目标，若目标是
  外部 `.d.ts` 里的顶层函数（如全局 `parseInt`，声明在 `node_modules/typescript/lib/lib.es5.d.ts`），
  `addFunctionLikeDeclaration()` → `fileId(externalSourceFile)` 懒建一个外部 FILE 节点并连
  `packageId → file CONTAINS`，把编译器 lib 文件当项目文件挂进 package。
- **根因 C 路径放大（下游）**：`pkg/api/graph/code_graph_builder.go` 从成员文件推导 package 目录，
  取 **字典序最小** 路径（`rel < existing`）。外部相对路径 `../../node_modules/typescript/lib/...`
  以 `.`(46) 开头，小于真实路径 `packages/...`(`p`=112)，故唯一 package 目录 = `typescript/lib`。
  （文件路径经 `pkg/graph/neo4j/writer.go:150` 写入 `file` 属性供下游读取。已用真实 `node
  path.relative` + 字典序比较 + 旧 worker 实跑三重验证。）

## 4. 修复方案

仅改 `deployments/docker/worker-ts/index.ts`（直击根因，对齐 Go/Java「package = 目录」+「外部依赖
无项目 FILE 节点」，通用、无项目专属硬编码）：

- **按目录派包**：新增 `packageKeyForRel`（文件相对目录）、`packageIdForKey`（懒建目录 package）、
  `ensureFileNode`（幂等建 FILE + 挂目录 package）。`registerFile`/`fileId` 统一走 `ensureFileNode`。
  移除构造器单一 package 与 `this.packageId` 字段，改 `packageIds: Map`。根目录文件归「根包」
  （名取 sourceRoot basename）。FILE / PACKAGE 节点带 `properties.package`（对齐 Java）。
- **排除外部/编译器文件**：新增 `isProjectSourceFile`（非 .d.ts + 源根内 + 非 node_modules）与
  `isExternalPath`（node_modules 段）。`emit()` 主过滤改用它（堵 tsconfig 拉 node_modules 的口）。
  `resolvedCallTarget()` 仅物化「项目源文件」里的调用目标，外部目标一律丢弃（对齐 Go
  `shouldFilterPkg`）——从源头堵死 lib 泄漏。`fileId()` 简化为委托 `ensureFileNode`，删除旧的
  外部懒注册旁路。

既有正确的 external 处理（import → `externalPackage`、未解析类型 → `externalType`，均无 FILE）保持不变。

## 5. 变更文件

- `deployments/docker/worker-ts/index.ts`：根因修复。
- `deployments/docker/worker-ts/testdata/monorepo/{index.ts, packages/alpha/index.ts,
  packages/beta/index.ts}`：合成多包 fixture（含 `parseInt` 触发 lib 泄漏路径）。
- `deployments/docker/worker-ts/test/package-ownership.test.js`：worker 级包归属契约测试。
- `deployments/docker/worker-ts/package.json`：`npm test` 串接新测试。
- `pkg/analyzer/typescript/analyzer_ownership_test.go`：Go 端到端集成测试（fail-closed 门禁）。
- `agentic/tasks/202606201505-ts-package-ownership/*`：5 文档 + commands。

## 6. 新增测试覆盖

- 多 package 按目录归属（monorepo alpha/beta + 根包）。
- node_modules / 编译器 lib `.d.ts` 排除（无对应 FILE 节点、无外部 package）。
- 每文件挂到正确目录 package（CONTAINS 校验）。
- 红绿双证：旧 worker 实跑复现单 package + lib 泄漏（测试 FAIL）；新 worker 全绿。

## 7. 验证结果

`go build ./...` EXIT 0；`go test ./pkg/analyzer/typescript/...` ok（集成测试真实运行 PASS，非
skip）；`gofmt -l` 空；`go vet` EXIT 0。worker fixture 真跑：`packages=3 files=3`，0 泄漏。
详见 04。

## 8. 高风险（P 级）闭环

- 风险：分析输出契约变更（单 package → 多 package；外部 .d.ts 不再入文件集）。仅影响 TS worker
  产物，其它语言分析器与下游 schema 不变。
- 回滚：`git revert` 本 commit 即恢复旧 worker；无 DB / proto 迁移，回滚无数据兼容问题。
- 灰度：worker 镜像独立发布，建议先隔离栈重分析 zod + 一个 Go 项目对账，再滚动主栈。
- 监控观察点：TS 项目 PACKAGE 节点 > 1、无含 node_modules 的 FILE、分组路径不含 typescript/lib、
  Go 项目分组回归无伤。

## 9. 闭环结论

代码、测试、本机症状级验证均已完成并落盘。唯一待办：主持方对线上 zod 做 **live 重分析** 验收
（脚本/部署由主持方执行，本任务按约束未触碰 docker/部署/重分析）。未 push。

### live 重分析验证建议

1. 用本分支 worker 镜像重分析 zod，查结构图：PACKAGE 节点应为多个，路径形如 `packages/zod/src`，
   不再出现 `typescript/lib`。
2. 查 FILE 节点 `file_path`：无任何含 `node_modules` 的条目。
3. 同镜像重分析一个 Go 项目（dogfood），确认包归属与改动前一致（回归无伤）。
4. 跨引擎对账：TS 与 Go 的 PACKAGE/FILE/CONTAINS 结构形态一致（均为多包 + 文件挂目录包）。
