#!/usr/bin/env node
// 症状级验证 profile-card 呈现面增强（task 202606221050）：三面板 + 类图/流程图 mermaid 真渲染 +
// 图索引 + 页内 Q&A。结论靠量 DOM，不靠"看着像"；console error 作门禁。
const { withPage } = require('../.agents/skills/frontend-verify/verify.cjs')
const PID = '971fb8c1-fad7-4a8a-b181-33132db7f064'

withPage(async (page, ctx) => {
    await ctx.goto(`/codesets/${PID}`, 4000)
    // 等 mermaid 异步渲染完（类图/流程图）。
    await ctx.sleep(3500)

    const r = await page.evaluate(() => {
        const txt = document.body.innerText || ''
        const svgs = Array.from(document.querySelectorAll('svg'))
        // mermaid 渲染成功 → svg 内含 <g> 等；失败 → 文本含 "Syntax error" / "error in text"
        const mermaidErr = /syntax error|error in text|mermaid version/i.test(txt)
        const diagramBlocks = document.querySelectorAll('.markdown-diagram-block').length
        // 类图特征：classDiagram 渲染后 svg 里有 classGroup / 节点矩形；用文案近似 + svg 计数
        const hasClassSection = /类型关系与数据模型/.test(txt)
        const hasInterfaceSection = /对外接口与边界/.test(txt)
        const hasFlowCaption = /流程\s*1\s*·/.test(txt)
        const hasCallsite = /关键调用点/.test(txt)
        // 章节标题（h2）
        const h2 = Array.from(document.querySelectorAll('h2')).map((e) => e.textContent.trim())
        // 三面板：粗略测最外层 grid/flex 列数——找包含"图索引"或"问答"的右栏
        const hasDiagramIndex = /图索引|图目录|图表索引/.test(txt)
        const hasQa = /问答|提问|Ask|向.*提问/i.test(txt)
        // file:line 链接（前端 linkify 成 a[href*="/files?"]）
        const fileLinks = document.querySelectorAll('a[href*="/files?"]').length
        return {
            svgCount: svgs.length, mermaidErr, diagramBlocks,
            hasClassSection, hasInterfaceSection, hasFlowCaption, hasCallsite,
            hasDiagramIndex, hasQa, fileLinks, h2,
            leak: /\/tmp\/job/.test(txt),
        }
    })

    await ctx.shot('/tmp/profile-surface.png')
    console.log('VERIFY_RESULT=' + JSON.stringify(r, null, 2))
}).catch((e) => { console.error('SCRIPT_ERR:', e.message); process.exit(2) })
