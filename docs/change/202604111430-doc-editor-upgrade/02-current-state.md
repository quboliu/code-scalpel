# 现状分析：文档模板模块当前实现（v2）

## 文档信息

- Task ID: `202604111430-doc-editor-upgrade`
- 日期: 2026-04-11
- 修订: v2

---

## 一、当前编辑器实现——需要完全废弃

### 1.1 现有编辑器

文件位置：`web/app/src/app/(dashboard)/doc-templates/[templateId]/page.tsx`

当前实现是**原生 HTML `<textarea>`** + `react-markdown` 预览，具体情况：

- **编辑**：纯文本 textarea，无语法高亮、无行号、无块级操作
- **预览**：右侧 react-markdown + remark-gfm 渲染
- **布局**：左右分屏（Source / Rendered）

**结论：这不是"需要升级的编辑器"，是需要完全丢弃的代码。** textarea 与目标的 Notion 级 Block Editor 没有任何可复用的部分。

### 1.2 项目中的其他编辑器资源

| 组件 | 技术 | 可复用性 |
|------|------|----------|
| Monaco Editor (`@monaco-editor/react`) | 代码文件查看 | **不复用于文档编辑**——Monaco 是代码编辑器，不是 Block Editor |
| react-markdown + remark-gfm | Markdown 渲染 | **部分复用**——可用于 Block Editor 之外的 Markdown 预览场景 |
| @antv/g6 | 图谱可视化 | **直接复用**——用于文档关系图谱 |
| Excalidraw | 白板绘图 | 不相关 |

### 1.3 需要清除的代码

升级后应直接删除的旧代码：

- `doc-templates/[templateId]/page.tsx` 中的 textarea 编辑器逻辑
- 分屏预览布局相关的所有代码
- 模板框架编辑模式（ThemeConfig.framework 的 textarea 编辑）

---

## 二、当前数据模型——需要扩展的部分

### 2.1 Template + TemplateVersion

```
Template: { ID, Kind, Engine, CategoryID, OwnerID, Name, Slug, Summary, Tags(JSONB), 
            Status, Visibility, LatestVersionNo }
            
TemplateVersion: { ID, TemplateID, VersionNo, Title, SystemPrompt, InstructionPrompt,
                   ContentSchema(JSONB), TemplateBody(TEXT), ThemeConfig(JSONB), 
                   ValidationRules(JSONB), IsDefault, CreatedBy, CreatedAt }
```

**关键限制**：
- `TemplateBody` 是纯 TEXT，只存 Markdown 文本，不支持 Block JSON
- 没有文档间链接关系的任何模型
- 没有模板提取记录的任何模型

**需要做的**：
- `TemplateVersion` 新增 `content_json` 字段存储 Tiptap JSON 格式内容
- `TemplateBody` 保留作为 Markdown 序列化版本（用于 Prompt 注入和导出）
- 新增 `DocumentLink` 模型
- 新增 `TemplateExtraction` 模型

### 2.2 CodesetTemplate 绑定

```
CodesetTemplate: { ID, ProjectID, TemplateID, VersionID, UserID, CreatedAt }
```

**关键限制**：只有最小绑定信息，没有关联描述、标签、强度等元信息。需要扩展。

### 2.3 GenerationArtifact

```
GenerationArtifact: { ID, GenerationRunID, ProjectID, ArtifactType, Engine,
                      Title, Summary, Status, ObjectKey, InlineContent(TEXT),
                      RenderedMeta(JSONB), PreviewText, VersionNo, 
                      ParentArtifactID, CreatedBy, CreatedAt, UpdatedAt }
```

**关键限制**：产物是单向输出，没有反向提取能力。`InlineContent` 是纯文本，无 Block 结构。

---

## 三、当前生成流程——需要增强的注入点

### 3.1 Prompt 构建（`pkg/generation/prompt.go`）

当前 `buildDeepSeekPrompts` 函数将模板信息注入 Prompt：

- `SystemPrompt` → 角色定义 + 模板的 system_prompt
- `UserPrompt` → 任务描述 + 模板元信息 + 代码集上下文 + 检索证据
- `TemplateBody` → 截断至 5000 字符后注入

**需要增强**：在 Prompt 构建时，额外注入关联的提取结果（结构骨架、格式规则、思路大纲），作为 few-shot reference。

### 3.2 Agent 合成器（`pkg/agent/synthesizer.go`）

当前合成器硬编码产出 Markdown，不感知模板系统。暂时不改，后续可考虑打通。

---

## 四、前端技术栈——决定选型的基础

### 当前技术栈

- **框架**：Next.js + React 18 + TypeScript
- **UI 库**：shadcn/ui + Radix UI + Tailwind CSS
- **图标**：Lucide React
- **图谱**：@antv/g6 v5
- **图表**：Mermaid, @viz-js/viz, Excalidraw
- **状态管理**：React Query (@tanstack/react-query)

### 选型约束

shadcn/ui + Tailwind 的设计体系决定了 Block Editor 应选择：
- 易与 Tailwind 集成的方案
- 基于 headless UI 理念、可自定义样式的方案
- React 生态原生支持的方案

这指向 **Tiptap**（ProseMirror-based，headless，Tailwind 友好，业界 Notion-clone 标准选型）。

---

## 五、双链系统——当前完全缺失

当前文档模板之间没有任何关联机制：

- 没有 `[[双链]]` 语法支持
- 没有文档间的引用关系追踪
- 没有反向链接查询
- 没有文档关系图谱
- 文档列表页没有展示链接关系

**这是一个从零开始建设的模块。**

---

## 六、模板提取——当前完全缺失

当前系统中：

- 没有从文档内容提取模板的任何逻辑
- `ThemeConfig.framework` 有"文档骨架"的概念雏形，但需要人工手写，无 LLM 自动提取
- 没有提取结果的可视化展示
- 没有提取结果到 Prompt 注入的通道

**同样是从零开始建设的模块。**
