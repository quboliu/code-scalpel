# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git -C . status / branch / log` | 确认 worktree 分支与基线 | branch fix/code-graph-package-path @ f1481e9c |
| 2 | `find ... code_graph_builder.go / map_geojson.go / cardsUaCodeAdapter.ts` | 定位关键文件 | 命中三文件 |
| 3 | Read code_graph_builder.go / cardsUaCodeAdapter.ts | 读后端 builder 与前端 adapter | 已读 |
| 4 | Read map_geojson.go + grep layerIdForPackage / 助手函数 | 调查 GeoJSON 干净 packageId 来源 | n.PackageID 来自 packageFromFilePath |
| 5 | Read domain_graph_builder.go / cardsModel.ts / code_graph_test.go | 读助手、前端聚层、旧测试 | 旧测试用干净 fixture 掩盖 bug |
| 6 | grep pkg: 前缀构造 / GetProjectKnowledgeFacts / graphNodesFromNeo4j | 追真实 package 节点 id 来源 | golang ir_converter `pkg:%s` 完整 import 路径 |
| 7 | Read golang/ir_converter.go (pkg/file/imports) | 确认内部/外部包节点与属性 | 外部包无 file_count/无 CONTAINS file |
| 8 | grep NODE_TYPE_MODULE | 查 Go 是否有 Module 节点 | Go 不发 Module 节点（不能靠它取模块根） |
| 9 | Read writer.go / typescript/analyzer.go | 确认 file 属性写入 + TS 走 Node worker 同 IR 契约 | `props["file"]=loc.GetFilePath()`；TS 同契约 |
| 10 | grep `/source/` + Read normalizeSemanticPath | 确认提取根剥离为全系统约定且本包已有复用件 | layout/lexicon/semantic-assets 三处；本包有 normalizeSemanticPath |
| 11 | grep CompiledGoFiles / lexicon engine_test | 取真实文件路径形态佐证 | `/tmp/job-123/source/pkg/agent/...` 绝对路径 |
| 12 | Read cardsModel.ts parseGeoJSON / ensurePackage | 确认前端按 packageId 聚合、0 文件包存活 | 不按 fileCount 过滤，External 存活 |
| 13 | Read ua-cards-code-native-adapter.test.ts | 看前端 adapter 测试 fixture | fixture packageId 自洽，改 district 不破 |
| 14 | `go build ./pkg/api/...` | 基线 + 改后构建 | 通过 |
| 15 | Edit code_graph_builder.go | 加常量 + 2 helper + 透传规范化 + 简化 layers 命名 | 完成 |
| 16 | Edit code_graph_test.go | 更新旧断言 + 新增规范化用例 + import strings | 完成 |
| 17 | `go test ./pkg/api/graph -run 'CardsUaCode|GetCardsUaCode' -v` | 目标测试 | 4 PASS |
| 18 | `go test ./pkg/api/graph` | 全包回归 | ok 无回归 |
| 19 | Edit cardsUaCodeAdapter.ts | districtFeature 改用 meta.packageId | 完成 |
| 20 | Edit ua-cards-code-native-adapter.test.ts | 新增 district-按-packageId / External 合并 2 用例 | 完成 |
| 21 | `npm ci`（worktree web/app） | worktree 缺 node_modules，安装依赖 | 装好（未改 lock/未碰主仓库） |
| 22 | `npm test -- ua-cards` | 前端单测 | 58 文件 / 261 测试 PASS |
| 23 | `npm run build` | 前端构建 | 通过 |
| 24 | `gofmt -l` / `go vet ./pkg/api/graph` | 格式 + 静态检查 | 干净 / 通过 |
