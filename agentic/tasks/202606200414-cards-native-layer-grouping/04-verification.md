# 部署与验证

## 测试结果

### 精准测试（5 个指定文件）
```
npm test -- ua-cards-model ua-cards-tour-highlight ua-cards-domain-mode ua-cards-domain-native-adapter ua-cards-chat-context

Test Files  5 passed (5)
      Tests 15 passed (15)
   Duration 810ms
```

### 完整 ua-cards 套件（58 个文件）
```
npm test -- ua-cards

Test Files  58 passed (58)
      Tests 259 passed (259)
   Duration 7.04s
```

### Build 验证
```
npm run build

✓ Compiled successfully
Linting and checking validity of types ...
[仅有预先存在的 react-hooks/exhaustive-deps 警告，无新增 TypeScript error]
✓ Generating static pages (34/34)
```

## 验证方式说明

- `ua-cards-model.test.ts`：调用真实 `buildUaCardsModel`，验证 `layerIdForPackage` 的通用化行为
  - `pkg/rag` → layer id `Pkg` ✓
  - `web/app` → layer id `Web`（portal-card `portal:layer:Web`）✓
- 其余 ua-cards 测试：使用直接构造的 layer fixture，验证不受此改动影响 ✓
- Build：TypeScript 编译无错误 ✓

## 注意事项

live 验收（native 结构图多层显示）需主持 agent 在真实环境部署后截图确认，本 worktree 不跑 docker compose。
