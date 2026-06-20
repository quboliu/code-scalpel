# 验证记录

## Focused 测试

```bash
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/node_modules/.bin/vitest run ua-cards-navigation-history.test.ts
```

结果：通过，1 个测试文件，10 个用例。

## 关联 Cards 测试

```bash
/home/quboliu/WorkSpace/ResumeProj/00-代码手术刀/code-scalpel/web/app/node_modules/.bin/vitest run ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-knowledge-search.test.ts ua-cards-command-registry.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-knowledge-info-panel.test.tsx
```

结果：通过，6 个测试文件，25 个用例。

## 前端构建

```bash
npm run build
```

结果：通过。构建过程中出现既有 ESLint warnings，未发现本切片新增阻断错误。

## 依赖处理

本 worktree 没有单独安装依赖。测试和构建期间临时将 `web/app/node_modules` 软链到主仓依赖目录，验证后已删除软链，避免重复安装和磁盘膨胀。
