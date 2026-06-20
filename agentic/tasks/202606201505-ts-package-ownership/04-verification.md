# 04 部署与验证

## 文档信息

- Task ID: 202606201505-ts-package-ownership
- 日期: 2026-06-20

> 约束：本任务不跑 docker compose / 不部署 / 不重分析线上项目（live 重分析由主持方验收）。
> 验证在本机以「真实 worker 跑合成 fixture」+ Go 测试完成，属症状级证据而非代码推演。

## 1. 根因复现（真实 worker 输出，红灯）

本机 `node v22.22.0`。`npm ci` 安装 worker 依赖（typescript@5.9 / protobufjs@7.5），`npm run
build` 编译 worker，对合成 monorepo fixture（`testdata/monorepo`：alpha/beta 两包 + 根文件，
alpha 调用全局函数 `parseInt`）跑 **修复前** 的 worker：

```
OLD packages: [ 'monorepo' ]                       ← 单一 package（根因 A）
OLD file count: 4  leaked node_modules FILE nodes: 1
OLD leaked sample: [ '../../node_modules/typescript/lib/lib.es5.d.ts' ]  ← 编译器 lib 泄漏（根因 B）
```

与线上 zod 症状一致：单 package + 把 `node_modules/typescript/lib/lib.es5.d.ts` 当项目文件。
包归属契约测试在旧 worker 上 **退出码 1（FAIL）**，确认测试能抓住该 bug。

## 2. 修复后验证（绿灯）

修复后重新构建 worker，同一 fixture：

```
package-ownership OK: packages=3 files=3 pkgs=[monorepo, packages/alpha, packages/beta]
```

- 3 个 package（按目录：根包 monorepo、packages/alpha、packages/beta）。
- 3 个文件，**0** 个 node_modules / 编译器 lib 文件。
- 每个文件挂到与其目录匹配的 package（CONTAINS 校验通过）。
- `parseInt` 不再被物化为项目函数节点。

## 3. Go 测试

`pkg/analyzer/typescript/analyzer_ownership_test.go` 通过 `pkg/analyzer/typescript` 的真实
Analyzer（subprocess 驱动 worker）端到端复跑同一 fixture，断言上述三点。fail-closed 门禁：
worker 未构建时 `t.Skip`（打印精确原因），`CS_TS_WORKER_E2E=1` 强制时 `t.Fatal`。

| 命令 | 结果 |
| --- | --- |
| `go build ./...` | EXIT 0 |
| `go test ./pkg/analyzer/typescript/...` | ok 0.445s（含 TestPackageOwnershipMonorepo 真实运行 PASS，0.46s 非 skip） |
| `gofmt -l pkg/analyzer/typescript/` | 空（无格式问题） |
| `go vet ./pkg/analyzer/typescript/...` | EXIT 0 |
| 门禁 skip（worker 缺失，非强制） | `--- SKIP`，PASS |
| 门禁 fatal（worker 缺失，`CS_TS_WORKER_E2E=1`） | `--- FAIL` |

worker 侧 `npm test` 已串接 `test/package-ownership.test.js`（与 smoke 并列）。

## 4. 工具链 / 清理

- `npm ci` 装的 `node_modules` 受根 `.gitignore` `**/node_modules/` 忽略；`dist` / tsbuildinfo
  为构建产物，验证后已删除。`git status` 仅剩预期改动（index.ts + 测试 + fixture + 任务文档）。
- 未跑 docker / 未部署 / 未重分析线上项目。

## 5. 残留 / 待 live 验收

- live 重分析 zod 后应观察：TS 项目 PACKAGE 节点数 > 1；无 `file_path` 含 node_modules 的 FILE；
  结构图分组路径不含 `typescript/lib`；Go 项目（dogfood）分组保持不变（回归无伤）。
