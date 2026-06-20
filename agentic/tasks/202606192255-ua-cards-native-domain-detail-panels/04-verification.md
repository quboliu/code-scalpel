# 04 验证记录

## Focused tests

```bash
npm --prefix web/app test -- ua-cards-domain-info-panel.test.tsx
```

结果：通过，1 个测试文件，4 个用例。

```bash
npm --prefix web/app test -- ua-cards-domain-info-panel.test.tsx ua-cards-knowledge-info-panel.test.tsx ua-cards-selection-info-panel.test.tsx ua-cards-domain-native-adapter.test.ts
```

结果：通过，4 个测试文件，15 个用例。

## 代码检查

```bash
git diff --check
```

结果：通过。

## 未执行项

- 未 push。
- 未部署。
- 未跑 compose。
- 未做移动端专项验证。

