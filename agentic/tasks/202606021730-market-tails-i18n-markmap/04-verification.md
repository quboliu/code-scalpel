# 04 部署与验证

task: 202606021730-market-tails-i18n-markmap

## 构建

- `go build ./pkg/api/market/ ./internal/bootstrap/` → OK
- `go test ./internal/bootstrap/ -run TestEngineSkills` → ok（引擎 skill 7 个，slug 列表含 markmap）
- 前端 `tsc --noEmit` → 0 error
- `docker compose -p deployments build server frontend` → 两镜像 Built（exit 0）

## 部署（live 栈 project=deployments）

- `docker compose -p deployments up -d --no-deps server frontend` → 仅 recreate server+frontend，未触碰 DB/卷。server 启动跑 seedSkills（upsertSystemSkill 幂等 by slug）。

## 症状级验证（真实 live endpoint + DB，非模拟）

| 项 | 期望 | 实测 |
| --- | --- | --- |
| markmap 引擎 skill 入库 | 存在 visibility=system | `draw-engine-markmap\|system\|draw` ✓ |
| 引擎 skill 总数 | 6→7 | 7 ✓ |
| `GET /market/assets?type=diagram_paradigm` | 200 | total=0（live 暂无图范式，端点正常）✓ |
| `GET /market/assets?type=all` | 含新 markmap skill | 170→171（+1=markmap system skill 经 listPublicSkills 上架）✓ |
| `GET /market/assets?type=diagram` | 141 基线 | 141 ✓ |
| i18n 标签 | 不显示原始 key | puppeteer：RAW_KEY_LEAK=false、「图范式」标签渲染 ✓ |
| /market console error | 0 | 0 ✓ |

## 数据完整性 + 测试垃圾清理

- 部署后发现 `diagram_sets` 为 142（141 builtin + 1 user）。按调试纪律查清：第 142 张是上一个 session（bcd27c8）/market Fork puppeteer 验证点 Fork 按钮留下的测试产物（owner=admin@codescalpel.local、名「目前的WAL文件流向 (d2) (fork)」、今天 08:42 创建、私有草稿）。本任务改动（i18n/market 谓词/markmap seed）不创建图集。
- 已 SQL 清理该遗留（连带 1 行 diagram_set_versions）→ 恢复 141 builtin / 0 user 基线。
- 文档 45 不变。

## 已知状态（非缺陷）

- live `diagram_templates` 表为空：图范式特性已部署但暂无 seed/用户蒸馏的范式内容，因此 Market system-inclusion 改动暂无真实 system 范式可展示。改动本身正确（与 listPublicSkills / diagramset.publicScopeWhere 同构），属前向兼容；一旦有 system 图范式即自动上架 Market。

## 状态

**已闭环上线。**
