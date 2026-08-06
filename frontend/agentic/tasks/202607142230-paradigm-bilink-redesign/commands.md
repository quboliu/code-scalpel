# S2b 前端命令记录

## 已执行

| 命令 | 用途 | 结果 |
| --- | --- | --- |
| `npm ci` | 按 lockfile 安装依赖 | 通过 |
| `npm run gen:api` | 由本仓 OpenAPI 重生成 `src/lib/api-types.gen.ts` | 通过 |
| `node -e "const fs=require('node:fs'); const YAML=require('yaml'); YAML.parse(fs.readFileSync('openapi/openapi.yaml','utf8'))"` | 定向检查 OpenAPI YAML 可解析 | 通过 |
| `npx eslint src/lib/api/domains/paradigms.ts src/lib/api/types/paradigms.ts` | paradigms API 域/类型定向静态检查 | 通过 |
| `npx vitest run src/__tests__/components/paradigm-soul-strip.test.tsx` | SoulStrip 三态、重试与抽屉定向测试 | 通过：1 file / 4 tests |

## 待主代理终验

| 命令 | 用途 | 状态 |
| --- | --- | --- |
| `npx vitest run src/__tests__/components/paradigm-detail-edit-confirmation.test.tsx src/__tests__/platform/modules.test.ts` | 详情编辑确认与 route-only 模块注册 | 待执行 |
| `npm run gate` | lint + typecheck + OpenAPI drift + test + build；Studio 变更命中时包含 ST smoke | 待执行 |

## Git 交付状态

- 已尝试对 API 批次执行 `git add`。
- worktree 实际 Git 目录位于父仓 `.git/worktrees/` 下，当前环境为只读，因此无法写入 index。
- API、SoulStrip/挂载、详情模块、货架/i18n、任务文档五个分批提交留待环境解锁；未 push。

## 约束

- 本任务不执行任何 Docker 操作。
- 不 push。
