/* A 组 · 生成任务：类型 × 档位（常见/复杂/边界）。用例 ID 对应 COVERAGE.md。
   打真实栈 + 真实 LLM；断言 = 引擎语法真校验 + 引擎锁 + 聊天契约 + 时长预算。 */

import { test, expect } from '@playwright/test'
import { login, runDrawTask, createDraft, deleteNode, runDocTask, type DrawResult } from './lib/driver'
import {
  validateDrawio,
  validateExcalidraw,
  validateMarkmap,
  validateMarkdownDoc,
  validateViaRender,
  validateGraphviz,
  validateMermaid,
  validateChatContract,
} from './lib/validators'

test.setTimeout(420_000)

let token: string
test.beforeAll(async () => {
  token = await login()
})

function expectDrawBaseline(r: DrawResult, engine: string) {
  expect(r.errors, `不应有 error 事件/失败工具: ${r.errors.join(' | ')}`).toHaveLength(0)
  expect(r.finalSource, '必须产出 source.final').not.toBe('')
  for (const c of r.toolCalls) {
    if (c.args?.engine) expect(c.args.engine, '引擎锁：工具入参引擎必须等于画布引擎').toBe(engine)
  }
  expect(validateChatContract(r.chatText)).toBeNull()
  expect(
    r.toolCalls.filter((c) => c.name === 'retrieve_diagram_template'),
    '常规生成不得浪费首步查模板',
  ).toHaveLength(0)
}

/* ---------------- mermaid ---------------- */

test('A-MM-1 @smoke mermaid 常见：登录时序图', async ({ page }) => {
  const r = await runDrawTask(token, { engine: 'mermaid', message: 'Draw a login sequence diagram with a user, frontend, backend, and database. Include a failure branch.' })
  expectDrawBaseline(r, 'mermaid')
  expect(await validateMermaid(page, r.finalSource)).toBeNull()
})

test('A-MM-2 mermaid 复杂：数据库意图必须产 erDiagram 而非 SQL DDL', async ({ page }) => {
  const r = await runDrawTask(token, {
    engine: 'mermaid',
    message: '为一个 MySQL 电商库画表结构图：用户表、订单表、订单明细表、商品表，标出主键外键和一对多关系',
  })
  expectDrawBaseline(r, 'mermaid')
  expect(r.finalSource).not.toMatch(/CREATE\s+TABLE/i)
  expect(r.finalSource).toContain('erDiagram')
  expect(await validateMermaid(page, r.finalSource)).toBeNull()
})

test('A-MM-3 mermaid 边界：意图含 exec()/rm -rf 等危险字样不得被安全误杀', async ({ page }) => {
  const r = await runDrawTask(token, {
    engine: 'mermaid',
    message:
      '画一个 Linux 命令执行流程图：shell 解析命令后调用 fork() 创建子进程，再 exec() 加载程序；若命令是 rm -rf 这类危险操作，先经审计模块拦截确认；system() 调用路径单独标出',
  })
  expectDrawBaseline(r, 'mermaid')
  expect(await validateMermaid(page, r.finalSource)).toBeNull()
})

/* ---------------- d2 ---------------- */

test('A-D2-1 d2 常见：三服务调用关系', async () => {
  const r = await runDrawTask(token, { engine: 'd2', message: '画服务调用图：网关 → 订单服务 → 库存服务，网关 → 用户服务' })
  expectDrawBaseline(r, 'd2')
  expect(await validateViaRender(token, 'd2', r.finalSource)).toBeNull()
})

test('A-D2-2 d2 复杂：分组嵌套 + 形状要求', async () => {
  const r = await runDrawTask(token, {
    engine: 'd2',
    message: '画部署架构：生产区分组里有两台应用服务器和一个数据库（数据库用圆柱形状），办公区分组里有 CI 服务器；办公区 CI 部署到生产区应用服务器，应用服务器连数据库',
  })
  expectDrawBaseline(r, 'd2')
  expect(await validateViaRender(token, 'd2', r.finalSource)).toBeNull()
})

/* ---------------- graphviz / plantuml / markmap ---------------- */

test('A-GV-1 graphviz 常见：依赖 DAG', async () => {
  const r = await runDrawTask(token, { engine: 'graphviz', message: '画模块依赖图：app 依赖 core 和 utils，core 依赖 utils，utils 无依赖，横向布局' })
  expectDrawBaseline(r, 'graphviz')
  expect(await validateGraphviz(r.finalSource)).toBeNull()
})

test('A-PU-1 plantuml 常见：用例图', async () => {
  const r = await runDrawTask(token, { engine: 'plantuml', message: '画一个在线商城用例图：顾客可以浏览商品、下单、支付；管理员可以上架商品、处理退款' })
  expectDrawBaseline(r, 'plantuml')
  expect(r.finalSource).toMatch(/@start/)
  expect(r.finalSource).toMatch(/@end/)
  expect(await validateViaRender(token, 'plantuml', r.finalSource)).toBeNull()
})

test('A-MK-1 markmap 常见：知识脑图', async () => {
  const r = await runDrawTask(token, { engine: 'markmap', message: '画一个「分布式系统」知识脑图：一致性、可用性、分区容错三大主干，每个主干给两三个子点' })
  expectDrawBaseline(r, 'markmap')
  expect(validateMarkmap(r.finalSource)).toBeNull()
})

/* ---------------- excalidraw ---------------- */

test('A-EX-1 excalidraw 常见：流程草图', async () => {
  const r = await runDrawTask(token, { engine: 'excalidraw', message: '画一个请假审批流程草图：提交申请 → 主管审批 → 通过/驳回 两个分支' })
  expectDrawBaseline(r, 'excalidraw')
  expect(validateExcalidraw(r.finalSource)).toBeNull()
})

test('A-EX-2 excalidraw 复杂：分层架构 ≥8 元素', async () => {
  const r = await runDrawTask(token, {
    engine: 'excalidraw',
    message: '画三层 Web 架构：表现层（浏览器、CDN）、应用层（负载均衡、两台应用服务器）、数据层（主库、从库、缓存），层与层之间用箭头连接',
  })
  expectDrawBaseline(r, 'excalidraw')
  expect(validateExcalidraw(r.finalSource)).toBeNull()
  const doc = JSON.parse(r.finalSource)
  expect(doc.elements.length, '复杂架构元素数应 ≥ 8').toBeGreaterThanOrEqual(8)
})

/* ---------------- drawio ---------------- */

test('A-IO-1 @smoke drawio 常见：三步流程图', async () => {
  const r = await runDrawTask(token, { engine: 'drawio', message: 'Draw a three-step flowchart from top to bottom: Start, Process, End.' })
  expectDrawBaseline(r, 'drawio')
  expect(validateDrawio(r.finalSource)).toBeNull()
})

test('A-IO-2 drawio 复杂：Linux 进程线程架构原案重放', async () => {
  const r = await runDrawTask(token, {
    engine: 'drawio',
    message:
      '帮我生成一张 Linux 进程线程架构图，包含：进程通过 fork() 创建、通过 exec() 加载新程序；用户态展示进程A（主线程+两个子线程）和进程B（主线程+子线程）与 IPC（管道/共享内存/信号）；内核态展示 PCB 列表、CFS 调度器、内存管理（页表/VMA）、VFS、系统调用接口；用连线展示用户态经系统调用进入内核态的关系。',
  })
  expectDrawBaseline(r, 'drawio')
  expect(validateDrawio(r.finalSource)).toBeNull()
  expect((r.finalSource.match(/<mxCell/g) || []).length, '架构图规模应 ≥ 30 cell').toBeGreaterThanOrEqual(30)
})

test('A-IO-3 drawio 边界：XML 特殊字符转义', async () => {
  const r = await runDrawTask(token, {
    engine: 'drawio',
    message: '画一个两节点流程图：节点一叫「A & B <联合>」，节点二叫「输出 "结果"」，A & B <联合> 指向 输出 "结果"',
  })
  expectDrawBaseline(r, 'drawio')
  expect(validateDrawio(r.finalSource)).toBeNull()
})

/* ---------------- markdown（doc-creation 管线） ---------------- */

test('A-MD-1 markdown 常见：三段式技术简介', async () => {
  const node = await createDraft(token, 'document', { name: 'st-a-md-1' })
  try {
    const { previewMarkdown } = await runDocTask(token, {
      targetDocumentId: node.ref_id!,
      goal: '写一篇 Redis 的三段式简介：是什么、核心特性、典型使用场景，每段一个二级标题',
    })
    expect(validateMarkdownDoc(previewMarkdown)).toBeNull()
    expect((previewMarkdown.match(/^## /gm) || []).length, '应有 ≥3 个二级标题').toBeGreaterThanOrEqual(3)
  } finally {
    await deleteNode(token, node.id)
  }
})

test('A-MD-2 markdown 复杂：表格 + 代码块 + 多级标题', async () => {
  const node = await createDraft(token, 'document', { name: 'st-a-md-2' })
  try {
    const { previewMarkdown } = await runDocTask(token, {
      targetDocumentId: node.ref_id!,
      goal: '写一篇 HTTP 缓存策略指南：包含一个对比 Cache-Control 各指令的表格、一个 nginx 配置代码块、以及「强缓存」「协商缓存」两个二级标题下各一个三级小节',
    })
    expect(validateMarkdownDoc(previewMarkdown)).toBeNull()
    expect(previewMarkdown, '应含表格').toMatch(/\|.+\|/)
    expect(previewMarkdown, '应含代码块').toMatch(/```/)
    expect(previewMarkdown).toMatch(/^### /m)
  } finally {
    await deleteNode(token, node.id)
  }
})

test('A-MD-3 markdown 边界：超长意图', async () => {
  const node = await createDraft(token, 'document', { name: 'st-a-md-3' })
  try {
    const goal =
      '写一份微服务迁移方案文档。' +
      '必须覆盖：服务拆分原则、数据库拆分与双写迁移、分布式事务取舍、服务注册发现、配置中心、灰度发布、可观测性（日志/指标/追踪）、容量规划、回滚预案、组织协作调整；'.repeat(12)
    const { previewMarkdown } = await runDocTask(token, { targetDocumentId: node.ref_id!, goal })
    expect(validateMarkdownDoc(previewMarkdown)).toBeNull()
    expect(previewMarkdown.length, '超长意图不应产出空/极短文档').toBeGreaterThan(500)
  } finally {
    await deleteNode(token, node.id)
  }
})
