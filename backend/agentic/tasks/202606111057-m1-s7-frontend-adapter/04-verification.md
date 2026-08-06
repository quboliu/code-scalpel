# M1 S7 前端适配验证记录

## 验证命令

- `cd web/app && npm ci --no-audit --no-fund`
- `cd web/app && npx tsc --noEmit`
- `cd web/app && npm run build`
- `rg -n "published_version_no|publishedVersionNo" web/app/src`
- `rg -n "sourceKind|source_kind" web/app/src`
- `rg -n "published_revision_id|publishedRevisionId" web/app/src/app web/app/src/components web/app/src/lib/api.ts`

## 实际结果

- `npm ci --no-audit --no-fund`：成功。输出仅包含依赖 deprecated warnings。
- `npx tsc --noEmit`：最终成功，零 TypeScript 错误。中途曾因 Market 适配器返回类型未标注导致 `visibility` 推断为 `string`，已修复并复验通过。
- `npm run build`：最终成功，Next.js 完成生产构建与静态页生成。构建输出仍有项目既有 lint warnings，未阻断 build；本次新增的范式列表 hook dependency warning 已修复。
- `published_version_no|publishedVersionNo`：`web/app/src` 零命中。
- `sourceKind|source_kind`：剩余命中均为来源筛选、请求参数、来源展示、builtin 徽标、缩略图来源处理或类型字段；不再作为公开 / 已发布 canonical 判定。
- `published_revision_id|publishedRevisionId`：剩余命中为 API 类型与文档工作台发布帧信息；文档列表与工作台公开状态已改读 `visibility`。

## 未执行项

- 按用户约束未运行 `git` / `docker`。
- 本任务未启动前端 dev server，也未做浏览器症状级验证；本次验收要求为 TypeScript、build 与 grep。
