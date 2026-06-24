# Scripts

本目录只保留当前仍有维护价值的执行脚本。历史阶段 smoke 不放在可执行入口里继续混用：

- `scripts/draw-v2-*` 已在 `202606240626-clean-old-draw-studio-smokes` 删除；Draw V2 的过程记录保留在历史任务与访谈文档中。
- `scripts/studio-browser-smoke.mjs` 已删除；它验证的是旧 `/projects/:id/studio` 页面，不是当前 Bucket 草稿盘。
- 当前 Draw / Workbench 回归优先使用 `draw-v3-*` 与 `workbench-doc-*.mjs` 系列脚本。

## Cards UA live smoke

`verify-ua-cards-parity.cjs` 用真实 Chromium 和真实 endpoint 验证 Cards 视图关键 UA 交互。凭证只走环境变量，不写死、不落盘、不打印。

```bash
CS_BASE_URL=http://localhost:3000 \
CS_API_URL=http://localhost:8080/api/v1 \
CS_EMAIL='<email>' \
CS_PASSWORD='<password>' \
CS_CODESET_ID='<codeset-id>' \
node scripts/verify-ua-cards-parity.cjs
```

也可提供 `CS_TOKEN` 跳过登录。未设置 `CS_CODESET_ID` 时，脚本会用 `/projects?page_size=20&include_public=true` 尝试挑第一个 codeset。

本地无 live 服务时可先做轻量校验：

```bash
node scripts/verify-ua-cards-parity.cjs --help
CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 node scripts/verify-ua-cards-parity.cjs --dry-run
```

脚本会输出 JSON 摘要；任一检查失败或捕获 console/page error 时退出非零。
