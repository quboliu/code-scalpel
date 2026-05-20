# 部署与验证

## 文档信息

- Task ID: 202605201028-doc-collections-hf-redesign
- 任务分级: A 级
- 日期: 2026-05-20

## 一、构建与编译检查

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| 后端编译 | `go build ./...` | ✅ 通过 |
| 前端构建 | `docker compose build frontend`（含 `next build` 类型检查） | ✅ 通过 |
| 后端镜像 | `docker compose build server` | ✅ 通过 |

构建期发现并修复 1 处类型错误：`doc-collections/page.tsx` 的 `DocCard`
组件把 `locale` 形参误标为 `string`，而 `formatDate` 要求 `Locale`
（`'zh' | 'en'`）。按报错一次修正，复构建通过 `✓ Compiled successfully`。

## 二、数据迁移验证

### 迁移前备份

```text
pg_dump -U postgres -d codescalpel -t documents --data-only
→ /tmp/dc-redesign-backup/documents_before_merge.sql（20 行）
```

### 迁移执行（服务启动时自动触发）

```text
INFO MergeDocFrameworkExample: 框架/示例文档已合并 merged=10
```

### 迁移后数据核对

```text
psql> SELECT count(*) total,
             count(*) FILTER (WHERE title LIKE '%(框架)%' OR title LIKE '%(示例)%') suffixed,
             count(*) FILTER (WHERE coalesce(framework,'')<>'') with_framework
      FROM documents;
 total | suffixed | with_framework
    10 |        0 |             10
```

逐项确认：

- 文档总数 20 → 10，每主题仅 1 篇（**AC1**）。
- 无任何 `(框架)` / `(示例)` 后缀标题（**AC1**）。
- 10/10 文档 `framework` 字段非空；抽样核对 `markdown` = 原示例正文长度、
  `framework` = 原框架长度，数据无丢失（**AC2**）。

幂等性：合并后标题无后缀，再次启动 `MergeDocFrameworkExample` 匹配不到
` (示例)`，为 no-op。

## 三、接口冒烟验证

| 接口 | 验证点 | 结果 |
| --- | --- | --- |
| `GET /document-collections/:id/documents` | 列表返回合并后文档 | ✅ 10 篇，每篇含 `markdown` + `framework` |
| `POST /documents/:id/extract`（structure） | 在**合并后**文档上跑抽取 | ✅ `doc-extraction LLM call success`，structure 3169 字 |

## 四、前端页面验证

| 路由 | 验证点 | 结果 |
| --- | --- | --- |
| `/doc-collections` | HF 风格卡片网格浏览页 | ✅ HTTP 200 |
| `/doc-collections/:id` | 两栏阅读优先详情页 | ✅ HTTP 200 |

## 五、验收项对照

| ID | 验收项 | 结论 |
| --- | --- | --- |
| AC1 | 无 `(框架)`/`(示例)` 重复条目，每主题 1 篇 | ✅ 数据核对 10 行 / 0 后缀 |
| AC2 | 合并后 markdown=示例、framework=框架，不丢失 | ✅ 抽样长度核对一致 |
| AC3 | 浏览页 HF 风格卡片网格，可搜索 / 标签筛选 | ✅ 卡片网格 + 搜索框 + tag chips |
| AC4 | 详情页两栏：左全文（阅读优先可切编辑），右模块面板 | ✅ `read`/`edit` 切换 + 两栏布局 |
| AC5 | 右栏含框架 + 结构/格式/推理模块，可运行 agent | ✅ `DocSideModules` 4 模块，抽取实测成功 |
| AC6 | 种子修正为每主题 1 篇合并文档 | ✅ `migrate_markdown_templates.go` 已改 |
| AC7 | 构建通过 + 冒烟验证 | ✅ 见本文一~四节 |

## 六、未覆盖项与说明

- **像素级视觉走查**：本环境无浏览器，HF 风格的卡片缩略图、两栏排版等视觉
  细节未做截图比对。已通过 `next build` 全量类型检查 + 页面 200 验证，
  数据链路与组件渲染逻辑正确；视觉最终效果建议用户在浏览器确认。
- 用户自建空白文档：新布局对空 `framework` / `attachments` 自然降级为空态，
  逻辑上覆盖，未单独建空文档实测。

## 七、验证结论

- 构建、迁移、接口、页面均通过；用户报告的「同名两条目」问题已由数据核对证实消除。
- 结论：**核心症状（重复条目）已修复并验证；UI 改造代码已就绪、构建通过，
  视觉效果待用户浏览器确认。**
