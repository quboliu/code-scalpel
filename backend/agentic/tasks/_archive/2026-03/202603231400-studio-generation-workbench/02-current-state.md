# 现状分析：Studio 工作台

## 当前功能实现位置

| 文件 | 职责 |
|------|------|
| `studio/page.tsx` | 主页面：模板绑定列表 + 画廊 + 源码编辑器 + 预览 |
| `studio/_components.tsx` | 共享组件：RunListCard, ArtifactListCard, WorkflowStepTimeline 等 |
| `studio/runs/[runId]/page.tsx` | 运行详情页（已完善） |
| `studio/artifacts/[artifactId]/page.tsx` | 产出物详情页（已完善） |
| `lib/api.ts` | API 客户端：workspace, generation, artifacts, templates |
| `lib/preset-templates.ts` | 预设模板数据 |
| `lib/i18n.tsx` | 国际化，已有完整的 studio.* 翻译 key |

## 关键代码路径

### 当前 page.tsx 逻辑
1. 加载 workspace bindings（已绑定到此项目的模板）
2. 加载所有 diagram 模板（画廊用）
3. 选中模板后加载其版本，取最新版本的 template_body
4. 左侧：绑定列表 + 画廊（搜索、引擎过滤、添加/移除）
5. 右侧：源码编辑器 + 图表预览 + 参数面板
6. 支持保存存档（createVersion）

### 后端 API 能力（已具备但前端未使用）

```
api.generation.create(projectId, {
  mode, target_kind, template_id, template_version_id,
  source_job_id?, output_language?, model_provider?, model_name?,
  request_config?
})
api.generation.list(projectId)  // 列出运行历史
api.artifacts.list(projectId)   // 列出产出物
```

## 已知问题

1. **page.tsx 只是编辑器**：没有生成入口、没有 prompt 输入、没有运行管理
2. **只加载 diagram 模板**：`kind: 'diagram'` 硬编码，缺少 document 模板支持
3. **i18n 翻译已就绪**：`studio.generateAction`、`studio.goalPlaceholder` 等 key 已定义但页面未使用
4. **_components.tsx 已就绪**：`RunListCard`、`ArtifactListCard` 等组件已实现但主页未引用
5. **preset-templates.ts 未使用**：预设模板可作为快速开始选项

## 数据流

```
当前：  模板选择 → 加载源码 → 手动编辑 → 预览渲染
目标：  模板选择 → 输入 prompt → api.generation.create → 轮询运行状态 → 展示产出物
```
