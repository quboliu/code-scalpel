# 部署与验证

## 文档信息

- Task ID: 202605210011-skill-editor-multiview
- 日期: 2026-05-21

## 一、构建/编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译 | `go build ./...` | ✅ 通过 |
| 后端静态检查 | `go vet ./pkg/api/agent/...` | ✅ 通过 |
| 前端类型检查 | `node_modules/.bin/tsc --noEmit` | ✅ 本次改动文件（skill-editor / skill-md / skill-detail-modal）全部无错 |
| 镜像构建 | `docker compose build server frontend` | ✅ 两镜像 Built（exit 0），前端 `next build` 通过即 TS 类型检查通过 |

说明：本项目无独立 ESLint 配置文件，`next build` 跳过 lint 阶段，类型安全由
`tsc` 与 next build 的 TypeScript 检查保证。

## 二、单元测试

本次未新增/修改 Go 或前端单元测试。后端改动为 handler 层字段白名单补全，
逻辑由下文接口级验证覆盖；前端三视图同步逻辑由客户端目测覆盖（第五节）。

## 三、部署步骤

```bash
docker compose -f deployments/docker-compose.yml build server frontend
docker compose -f deployments/docker-compose.yml up -d server frontend
```

部署后 `codescalpel-server` / `codescalpel-frontend` 均 `Up`，server `/ready`
返回 `database/neo4j connected`。本次未改后端 worker 共享代码，worker 系列容器
未重建。

## 四、后端接口级验证

脚本 `/tmp/verify_skills_v2.py`，验证补全字段的创建与更新，结果全部 PASS：

```text
[PASS] POST 创建技能成功 (201)
[PASS] category 写入正确 (generation)
[PASS] target_type 写入正确 (document)
[PASS] model_provider 写入正确 (deepseek)
[PASS] model_name 写入正确 (deepseek-chat)
[PASS] icon 写入正确 (Bot)
[PASS] color 写入正确 (blue)
[PASS] config 写入正确 ({'output_shape': ['章节A', '章节B']})
[PASS] allowed_tools 写入正确 (['list_packages', 'get_source_code'])
[PASS] PUT 更新成功 (200)
[PASS] category 更新生效 (exploration)
[PASS] model_provider 更新生效 (openai)
[PASS] model_name 更新生效 (gpt-4o)
[PASS] target_type 更新生效 (codeset)
[PASS] config 更新生效 ({'output_shape': ['仅一节']})
RESULT: PASS
```

结论：此前 create/update 接口丢弃的字段（`target_type` / `config` /
`model_provider` / `model_name` / `category`）现已能正确落库；`config` 作为
对象传入、按 JSON 字符串存入 jsonb 列的链路工作正常。

## 五、核心场景冒烟（无头可验项）

| 场景 | 验证 | 结果 |
| --- | --- | --- |
| `/skills` 页面 | `curl` HTTP 状态 | ✅ 200 |
| `/codesets/[id]/agent/decks`（共用 SkillEditor 的另一处） | `curl` HTTP 状态 | ✅ 200，SSR 未因三视图重构损坏 |
| 后端健康 | `/health`、`/ready` | ✅ 200 |

## 六、待用户浏览器目测（客户端 JS 渲染，无头不可验）

三视图编辑器的交互属客户端渲染，需用户在浏览器实际操作确认：

1. **三视图存在**：打开任一自定义技能的编辑界面（`/skills` 详情弹窗点「编辑」，
   或项目工作台 `/codesets/[id]/agent/decks`），编辑器顶部有「表单 / JSON /
   SKILL.md」三个 Tab。
2. **表单字段补全**：表单视图可见并可编辑分类、作用对象、工具白名单、模型、
   图标、颜色等此前未暴露的字段。
3. **视图同步**：
   - 表单改名称 → 切到 JSON，JSON 中 `name` 同步更新。
   - JSON 改字段 → 切回表单，表单同步。
   - SKILL.md 改 frontmatter / 正文 → 切到表单 / JSON 同步。
4. **语法错误拦截**：在 JSON 视图故意写错语法，应出现红色错误提示，且切换
   视图 / 保存被拦截并提示先修正。
5. **SKILL.md 仅 freeform**：strategy 技能的 SKILL.md Tab 为禁用态；freeform
   技能可正常进入。
6. **保存生效**：三视图任一编辑后保存，技能字段正确落库。
7. **两处入口均正常**：`/skills` 详情弹窗与项目工作台 decks 页面的编辑器都工作。

> 无头环境无法验证 Monaco 编辑器渲染与三视图同步的实际交互，故上述 7 项标记
> 为「待用户确认」。

## 七、验证结论

- 构建、后端接口级验证、无头冒烟：**全部通过**。
- 三视图编辑器的客户端交互：**待用户在浏览器确认**（第六节 7 项）。
