# 部署与验证

## 文档信息

- Task ID: 202605210040-skill-editor-readonly-view
- 日期: 2026-05-21

## 一、构建/编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 前端类型检查 | `node_modules/.bin/tsc --noEmit` | ✅ 本次改动文件（skill-editor / skill-detail-modal）全部无错 |
| 镜像构建 | `docker compose build frontend` | ✅ Built（exit 0），`next build` 通过即 TS 类型检查通过 |

本任务为纯前端改动，不涉及后端，server / worker 镜像未重建。

## 二、单元测试

本次未新增/修改单元测试。改动为「为既有组件增加只读分支 + 简化弹窗结构」，
由构建检查与客户端目测覆盖。

## 三、部署步骤

```bash
docker compose -f deployments/docker-compose.yml build frontend
docker compose -f deployments/docker-compose.yml up -d frontend
```

部署后 `codescalpel-frontend` `Up`，`/skills` 在约 6 秒内可访问。

## 四、核心场景冒烟（无头可验项）

| 场景 | 验证 | 结果 |
| --- | --- | --- |
| `/skills` 页面 | `curl` HTTP 状态 | ✅ 200 |
| `/codesets/[id]/agent/decks`（共用 SkillEditor 的另一处） | `curl` HTTP 状态 | ✅ 200，SSR 未因 SkillEditor 增加只读分支而损坏 |

## 五、待用户浏览器目测（客户端 JS 渲染，无头不可验）

只读模式与弹窗结构调整属客户端交互，需用户在浏览器确认：

1. **内置技能进入三视图**：`/skills` 点击带「内置」徽章的技能卡片，弹窗内是
   完整的三视图编辑界面（表单 / JSON / SKILL.md 可切换），标题为「查看技能」。
2. **内置技能全只读**：表单所有控件（输入框、下拉、勾选框、步骤增删按钮等）
   均不可编辑；JSON / SKILL.md 的 Monaco 编辑器为只读。
3. **字段完整展示**：内置技能只读界面照常展示其全部字段——名称、描述、分类、
   作用对象、执行模式、输出格式、步骤 / 工具白名单、提示词、模型、图标、颜色。
4. **复制入口保留**：内置技能只读界面底部有「复制到项目并自定义」按钮，点击进入
   项目选择，可正常复制。
5. **自定义技能仍可编辑**：点开自定义技能（或复制出的副本），界面可编辑、可保存。
6. **项目工作台不受影响**：`/codesets/[id]/agent/decks` 新建 / 编辑技能正常。

> 无头环境无法验证 Monaco 渲染与控件禁用态的实际表现，故上述 6 项标记为
> 「待用户确认」。

## 六、验证结论

- 构建检查、无头冒烟：**全部通过**。
- 只读编辑界面的客户端交互：**待用户在浏览器确认**（第五节 6 项）。
