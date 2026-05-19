/**
 * /graph-templates/[templateId] —— Deprecated route.
 *
 * templates → diagram-sets 融合 M5（task 202605182307）：
 * 详情页迁移到 /diagram-sets/[id]。但旧 templates.id 与新 diagram_sets.id 是
 * 不同 namespace 的 UUID，复用 ID 段会让用户被打到一个永远不存在的详情页。
 *
 * Hotfix（task 202605190202 P1-6）：
 * 一律 redirect 到列表页 + query 提示，避免"未找到该图集"的死路。
 * 列表页 (/diagram-sets/page.tsx) 解析 from=legacy 显示一行 banner。
 */
import { redirect } from 'next/navigation'

export default function GraphTemplateDetailRedirect({ params }: { params: { templateId: string } }) {
    redirect(`/diagram-sets?from=legacy&legacy_id=${encodeURIComponent(params.templateId)}`)
}
