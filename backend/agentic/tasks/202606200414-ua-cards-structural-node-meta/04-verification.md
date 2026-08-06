# 04 验证

## 构建验证

### npm install
```
已执行（background），exit code 0。
```

### vitest 目标测试文件
```
npm test -- --reporter=verbose ua-cards-code-native-adapter ua-cards-selection-info-panel
```

结果：**12/12 passed，2 files passed**

#### adapter 测试（6 case）
- `projects a UA code graph onto the canonical structural CardsGraphModel` ✅
- `fails closed for malformed UA code graph input without throwing` ✅
- `drops symbols with no fileId and records a diagnostic instead of throwing` ✅
- `passes through tags and languageNotes from UA code node to CardsSymbol` ✅（新增）
- `omits tags and languageNotes from CardsSymbol when UA node has empty tags and no languageNotes` ✅（新增）
- `skips dangling relationship edges and records a diagnostic` ✅

#### panel 测试（6 case）
- `renders the empty UA-style selection state with graph metrics` ✅
- `renders package children with cohesion and navigable file rows` ✅
- `renders file source location and defined symbols` ✅
- `renders languageNotes collapsible and tags chips for symbol with these fields` ✅（新增）
- `does not render languageNotes section or tags row when symbol has none` ✅（新增）
- `groups symbol one-hop relationships by direction and type` ✅

### Next.js build
```
npm run build
```
结果：**构建通过，无新增 error，仅既有 ESLint warning**

## 验证矩阵

| 验收标准 | 证据 |
|----------|------|
| adapter 透传 tags/languageNotes | 新 adapter test case ✅ |
| 空 tags + 无 languageNotes 时字段 undefined | 新 adapter test case ✅ |
| 面板展示可折叠 languageNotes（展开前内容隐藏） | 新 panel test case ✅ |
| 面板展示 tags chips | 新 panel test case ✅ |
| 字段缺失时不渲染 | 新 panel test case ✅ |
| TypeScript build 通过 | `npm run build` exit 0 ✅ |
