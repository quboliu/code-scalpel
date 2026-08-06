# commands

- `git status --short`
- `sed -n '1,260p' agentic/tasks/202607082153-frontend-security-hardening/03-design.md`
- `rg -n "/api/draw/render|draw/render" src docker-compose.yml Dockerfile Dockerfile.cached --glob '!node_modules'`
- `rg -n "dangerouslySetInnerHTML|securityLevel|sanitizeDrawioSvg|DOMPurify|dompurify" src package.json vitest.config.ts --glob '!node_modules'`
- `rg -n "CodeTickerBackground|code-ticker-background|AnatomyDiagram|home/anatomy|components/ui/language-toggle|LanguageToggle|BucketExplorer|TagManagerDialog|DocEditor" src --glob '!node_modules'`
- `npm install --package-lock-only --ignore-scripts`（失败：registry DNS `EAI_AGAIN`，未改用联网 workaround）
- `npm cache ls @types/dompurify --json`
- `npm ci --offline --ignore-scripts`
- `npm run typecheck`
- `npm run test`（首次失败：Vitest 误收集 e2e Playwright spec；sanitizer 测试断言 `<use href>` 过强）
- `npm run test`（修复后通过）
- `npm run build`
- `npm run typecheck`（最终复跑通过）
- `npm ci --offline --ignore-scripts --dry-run`
- `git add ... && git commit ...`（失败：`.git/worktrees/fix-frontend-security-hardening/index.lock` 位于只读文件系统，未产生 staged 变更）
