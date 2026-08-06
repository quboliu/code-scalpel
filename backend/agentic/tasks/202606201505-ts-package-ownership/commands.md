# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status / branch / log` | 确认分支 fix/ts-package-ownership、HEAD b8c5f6c6、工作树干净 | 成功 |
| 2 | `ls/wc pkg/analyzer/typescript` | 看 TS 分析器文件规模 | analyzer.go 123 行（subprocess 外壳） |
| 3 | Read analyzer.go / analyzer_test.go | 确认归属逻辑不在 Go 侧，在 Node worker | 关键纠偏 |
| 4 | `find / grep worker-ts` | 定位 worker 源码 `deployments/docker/worker-ts/index.ts` | 找到 |
| 5 | Read index.ts | 定位根因 A（单 package 构造器）/ B（fileId 懒注册外部 .d.ts） | 命中 |
| 6 | `grep proto / 下游 package path` | 找下游 `code_graph_builder.go` 取字典序最小路径 | 命中根因 C |
| 7 | `grep neo4j writer file_path` | 确认 `writer.go:150` 把 location.file_path 写入 `file` 属性 | 验证链路 |
| 8 | `grep golang/javajdt 归包` | 对照 Go/Java「package=目录」+ 外部依赖无 FILE | 取参照 |
| 9 | `node -e path.relative/字典序` | 真实验证外部相对路径格式 + 字典序最小性 | relLib < relReal == true |
| 10 | `node --version / go version / npm` | 工具链：node v22.22.0 / go 1.26.0 / npm 11.8.0 | 可用 |
| 11 | `git check-ignore / grep .gitignore` | 确认 `**/node_modules/` 忽略、dist 不忽略 | 据此构建到位/清理 |
| 12 | Edit index.ts ×5 | 实施修复（按目录派包 + 排除外部 + gate 调用目标） | 成功 |
| 13 | `grep this.packageId` | 确认无悬挂引用 | 干净 |
| 14 | `npm ci`（worker 目录） | 装 typescript/protobufjs 依赖 | added 15 packages |
| 15 | `npx tsc --noEmit` | 类型检查修复后的 worker | EXIT 0 |
| 16 | 写 testdata/monorepo fixture + test/package-ownership.test.js | 合成多包 + lib 泄漏触发用例 | 成功 |
| 17 | `npm run build && node test/smoke.js && node test/package-ownership.test.js` | 真跑修复后 worker | smoke OK；ownership OK packages=3 files=3 |
| 18 | `git stash push index.ts` + rebuild + 跑 fixture | 复现旧 worker bug（红灯） | OLD packages=['monorepo']，leaked lib.es5.d.ts=1，测试 FAIL |
| 19 | 加 parseInt 到 alpha fixture + rebuild | 让 fixture 触发根因 B（顶层函数 lib 泄漏） | 新 worker 仍绿；旧 worker 泄漏 1 |
| 20 | `git stash pop` + rebuild | 还原修复 | 成功 |
| 21 | 写 pkg/analyzer/typescript/analyzer_ownership_test.go | Go 端到端集成测试（fail-closed 门禁） | 成功 |
| 22 | `go test ./pkg/analyzer/typescript/... -v` | 跑 Go 测试 | 全 PASS，集成测试真实运行 0.46s |
| 23 | `go build ./...` | 全量构建 | EXIT 0 |
| 24 | `go test ./pkg/analyzer/typescript/...` | 全包测试 | ok 0.445s |
| 25 | `gofmt -l pkg/analyzer/typescript/` | 格式检查 | 空（干净） |
| 26 | `go vet ./pkg/analyzer/typescript/...` | vet | EXIT 0 |
| 27 | `CS_TS_WORKER_INDEX=/nonexistent go test ...`（±E2E=1） | 验证 fail-closed 门禁 | 非强制 SKIP；强制 FAIL |
| 28 | `rm -rf dist node_modules` + `git status` | 清理构建产物 | 仅剩预期改动 |
| 29 | Edit package.json | `npm test` 串接新测试 | 成功 |
| 30 | `git commit` | 提交（不 push） | 见 05 / 终报 |
