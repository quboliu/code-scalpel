# 部署与验证

## 文档信息

- Task ID: 202605202302-skills-card-detail-customize
- 日期: 2026-05-20

## 一、构建/编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译 | `go build ./...` | ✅ 通过 |
| 后端静态检查 | `go vet ./internal/models/... ./pkg/agent/... ./pkg/api/agent/...` | ✅ 通过 |
| 前端类型检查 | `node_modules/.bin/tsc --noEmit` | ✅ 本次改动 5 个文件全部无错 |
| 镜像构建 | `docker compose build server worker frontend` | ✅ 三镜像 Built (exit 0) |

前端 `tsc` 另有 5 个报错，均在 `src/__tests__/` 下、引用 `graph/_lib/` 不存在
模块，属与本任务无关的预存错误（本次未触碰这些测试文件）。

## 二、单元测试

本次未新增/修改 Go 单元测试。后端改动为「新增字段 + 透传参数 + 存在性校验」，
逻辑以下文的接口级集成验证覆盖。

## 三、数据库迁移验证

GORM AutoMigrate 在 server 启动时自动建列。部署后查询 `skills` 表确认：

```text
=== skills 表 project_id 列 ===
 project_id | uuid | YES        ← 可空，类型 uuid

=== project_id 索引 ===
 idx_skills_project_id          ← 索引已建
```

存量 16 条技能 `project_id` 均为 NULL，既有查询/运行不受影响。✅

## 四、部署步骤记录

```bash
# 1. 构建镜像
docker compose -f deployments/docker-compose.yml build server worker frontend

# 2. 部署（重建镜像/配置变化的容器）
docker compose -f deployments/docker-compose.yml up -d
```

部署后容器状态：`codescalpel-server` / `codescalpel-frontend` /
`codescalpel-worker` / `worker-java` / `worker-rust` / `generation-worker`
均 `Up`，server `/ready` 返回 `database/neo4j connected`。

## 五、后端接口级集成验证

脚本 `/tmp/verify_skills.py`（以演示账号登录后逐项断言），结果全部 PASS：

```text
[PASS] GET /agent/skills 返回 200, 技能数=16
[PASS] 存在内置技能 (visibility=system), 数量=16
[PASS] GET /projects 返回 200, 项目数=1
       使用内置技能: 架构分析师 ；目标项目: gin (default sample)
[PASS] PUT 内置技能被拒绝 (400, msg=cannot edit system card deck; copy it first)
[PASS] POST copy 带 project_id 成功 (201)
[PASS] 副本 project_id == 目标项目
[PASS] 副本 visibility == private
[PASS] PUT 复制出的私有副本成功 (200)
[PASS] 副本描述更新生效
[PASS] 复制出的副本出现在 /agent/skills 列表中
[PASS] 列表中副本 project_id 正确
[PASS] POST copy 带不存在的 project_id 被拒绝 (400, msg=project not found: ...)
RESULT: PASS
```

该验证完整覆盖了需求的核心因果链：

- **内置技能只读**：`PUT /agent/skills/:id` 对 `visibility=system` 返回 400。
- **复制并绑定项目**：`POST .../copy` 带 `project_id` 成功，副本 `project_id`
  等于目标项目、`visibility=private`。
- **副本可改**：对复制出的私有副本 `PUT` 成功且字段更新生效。
- **非法项目拦截**：`project_id` 指向不存在的项目时复制被拒绝。

> 备注：`Skill.ProjectID` 使用 `json:"project_id,omitempty"`（与既有
> `owner_id` 字段一致的 Go 惯例），内置技能 `project_id=NULL` 时该字段在 JSON 中
> 省略；前端 `Skill` interface 将其声明为可选字段 `project_id?: string`，逻辑
> 上以 `skill.project_id ? ...` 安全处理省略/有值两种情况。验证脚本初版误将
> 「所有技能都含 project_id 字段」作为断言，已修正为「复制出的副本在列表中
> project_id 正确」——核心结论不受影响。

## 六、核心场景冒烟验证（无头可验项）

| 场景 | 验证 | 结果 |
| --- | --- | --- |
| `/skills` 页面 | `curl` HTTP 状态 | ✅ 200 |
| `/codesets/[id]/agent/decks` 页面（重构后） | `curl` HTTP 状态 | ✅ 200，SSR 未因抽取 `SkillEditor` 损坏 |
| 后端健康 | `/health`、`/ready` | ✅ 200，DB/Neo4j connected |

## 七、待用户浏览器目测（客户端 JS 渲染，无头不可验）

以下为客户端交互，需用户在浏览器实际操作确认：

1. **卡片可点开**：`http://192.168.67.3:3000/skills`
   点击任意技能卡片，应弹出详情弹窗，展示该技能完整内容（步骤/工具、提示词等）。
2. **内置技能只读**：点开带「内置」徽章的技能，弹窗应为只读，底部为
   「复制到项目并自定义」按钮，无「编辑」入口。
3. **复制到项目**：在内置技能弹窗点「复制到项目并自定义」→ 选择代码集项目（如
   `gin (default sample)`）+ 填副本名 → 确认复制；列表刷新后出现新副本，卡片上
   带项目归属标签。
4. **自定义技能可编辑**：点开「自定义」技能（或上一步复制出的副本），弹窗底部为
   「编辑」按钮，点击进入内联编辑器，改动后保存成功。
5. **防误关**：在编辑/复制态点击遮罩或按 Esc，弹窗不应关闭（须经「取消/返回」
   退回只读态再关闭）。

> 无头环境无法验证客户端 JS 渲染与像素级表现，故上述 5 项标记为「待用户确认」。

## 八、验证结论

- 构建、数据库迁移、后端接口级集成验证、无头冒烟：**全部通过**。
- 客户端交互目测：**待用户在浏览器确认**（第七节 5 项）。
