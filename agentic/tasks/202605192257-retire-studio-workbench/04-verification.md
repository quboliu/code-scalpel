# 04 部署与验证 — 下线 Studio 工作台

## 文档信息

- Task ID: 202605192257-retire-studio-workbench
- 日期: 2026-05-19

## 构建验证

```bash
docker compose build frontend   # PASS
```

Next.js 严格模式会对未使用的导入报错，构建通过即证明：
- `layout.tsx` / `codesets/[id]/page.tsx` 的 `Sparkles` 死导入已清除
- 所有 `t('studio.*')` 调用都能解析到现存的 i18n 键（删错键会在类型层暴露）

## 悬挂引用核查

```bash
grep -rn 'backToStudio' web/app/src                  # 无残留
grep -rn "studio.title'|studio.kicker'|..." web/app/src  # 已删键无引用
grep -rn 'Sparkles' layout.tsx codesets/[id]/page.tsx    # 无残留
grep -rn '/studio["\`'\'']' web/app/src                  # 无指向工作台页的 bare 链接
```

全部为空 —— 没有指向已删 `studio/page.tsx` 的死链，没有引用已删 i18n 键。

## i18n 键变更核对

| 操作 | 键 | locale |
| --- | --- | --- |
| 删除 | `layout.studio` | en + zh |
| 删除 | `projectOverview.studio` / `studioDesc` / `openStudio` | en + zh |
| 删除 | `studio.*` 区段 28 个死键（kicker/title/subtitle/fields.mode 等） | en + zh |
| 重命名 | `studio.backToStudio` → `studio.backToAgent` | en + zh |
| 保留 | `studio.*` 区段 8 个仍被 agent 运行页复用的键 | en + zh |

保留的 8 键经 `grep --exclude=i18n.tsx` 核对确认仍被 `agent/run/[slug]/page.tsx`
引用：`diagramSetSelectPlaceholder` / `fields.diagramSet` / `fields.referenceDocs` /
`previewSelectDiagramSet` / `previewTitle` / `referenceDocsAddPlaceholder` /
`referenceDocsHint` / `tooManyRefDocs`。

## 部署

```bash
docker compose up -d frontend   # frontend 容器重启到新镜像
```

## 浏览器症状级验证（建议用户操作）

| 路径 | 期望症状 |
| --- | --- |
| `http://localhost:3000/codesets/<id>` | 顶部导航无 Studio tab；overview 区无 Studio QuickLink |
| `http://localhost:3000/codesets/<id>/studio` | 404（工作台页已删，预期行为） |
| `http://localhost:3000/codesets/<id>/agent/run/paper` | paper 卡运行页正常，D3 参考文档 UI 文案完整（验证保留的 8 个 i18n 键生效） |
| paper 卡产出后点产物 | 进入 `studio/artifacts/<id>`，「返回」按钮指向 `/agent`，不再 404 |

## 综合验收

| ID | 项 | 状态 |
| --- | --- | --- |
| AC1 | `studio/page.tsx` 已删除 | ✅ |
| AC2 | codeset 顶部导航无 Studio tab | ✅（layout.tsx tabs 数组已移除该项） |
| AC3 | codeset overview 无 Studio QuickLink | ✅ |
| AC4 | `studio/runs` 与 `studio/artifacts` 详情页保留可达 | ✅（文件保留，agent 流程链接不变） |
| AC5 | runs/artifacts 返回按钮指向有效页（`/agent`） | ✅ |
| AC6 | `docker compose build frontend` 通过 | ✅ |

## 已知限制

- `studio/runs` 与 `studio/artifacts` 仍位于 `/codesets/[id]/studio/` 路径下，
  URL 仍含 `studio` 段。路径迁移属更大范围改动，留作独立任务（03-design 方案 C）。
- `studio/_components.tsx` 中 `RunListCard`、`QuickLinkCard`、`studioIcons` 等仅
  原 page.tsx 使用的 export 现已无引用，但未使用 export 不影响构建，本任务未深挖清理。
- `studio/runs/[runId]/page.tsx` 第 88 行仍引用 `run.template?.name`（迁移前遗留字段），
  属前置任务 202605191058 的前端类型未完全收口，非本任务范围。
