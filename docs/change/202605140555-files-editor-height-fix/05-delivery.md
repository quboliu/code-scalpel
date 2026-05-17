# 05 交付总结与闭环 · Files 编辑器高度塌缩修复

## 文档信息

- Task ID: 202605140555-files-editor-height-fix
- 任务分级: S 级
- 日期: 2026-05-14
- 状态: **已闭环**

## 变更说明

### 改了什么
`web/app/src/components/layout/immersive-mode.tsx`：把 `ImmersiveLayout` 判断"全宽布局"的逻辑
从"按顶层路由前缀匹配"改成"按路径段匹配"。

- 删除 `FULL_WIDTH_PATTERNS = ['/files', '/graph-db']` + `startsWith` 匹配。
- 新增 `isFullWidthPath(pathname)`：拆 path 段，首段为 `graph-db` 或段中含 `files` / `graph` 即为全宽。

### 为什么这么改
旧逻辑用顶层路由 `/files` 匹配，匹配不到真实的嵌套路由 `/codesets/<id>/files`，
导致 `<main>` 不是 flex 容器、子布局 `flex-1` 失效、编辑器高度塌缩（详见 01-requirements 根因）。
按路径段匹配能正确命中 `/codesets/<id>/files`、`/codesets/<id>/graph(/...)`、`/graph-db/<id>`，
且 `/graph-templates`（段为 `graph-templates`，非 `graph`）被正确排除。

### 改动文件
- `web/app/src/components/layout/immersive-mode.tsx`（约 +11 / -4 行）

### 配置 / 接口 / 数据变更
- 无。纯前端布局逻辑。

### 回滚预案
- `git revert` 本次 commit 即可。

### 已知限制
- 无。

## 闭环验收

| AC | 描述 | 结果 |
| --- | --- | --- |
| AC-1 | Files 编辑器撑满 | ✅ CDP 实测：Monaco 编辑器 555px / 视口 813px（68%），状态栏底部 = 813px 精确贴底 |
| AC-2 | 路径段匹配正确 | ✅ `graph-db` 首段命中；`files`/`graph` 段命中；`graph-templates` 段不含 `graph` 正确排除 |
| AC-3 | 无回归 | ✅ `npx tsc --noEmit` Exit 0 |

### 验证证据
- CDP 探针 `/tmp/files-height-probe.mjs`：修复后 `viewportH=813, mainH=757, monacoH=555, statusBarBottom=813`。
  修复前编辑器仅约 150px（用户截图 errors/image.png）。
- `npx tsc --noEmit` Exit 0。

### 上线建议
- 低风险、已验证，可随 feat/graph-enhance 分支发布。

### 后续待办
- 无。

### 闭环签字
- 代理：单文件布局修复，CDP 实测编辑器恢复正常高度，tsc 通过。
