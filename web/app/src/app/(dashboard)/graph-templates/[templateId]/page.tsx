/**
 * /graph-templates/[templateId] —— Deprecated route.
 *
 * templates → diagram-sets 融合 M5（task 202605182307）：
 * 详情页迁移到 /diagram-sets/[id]。路径段 :templateId 直接当 :id 复用
 * （UUID 字符串一致；旧 templates.id 与新 diagram_sets.id 不会冲突，
 * 不存在的 id 在新页面里会显示"未找到"）。
 */
import { redirect } from 'next/navigation'

export default function GraphTemplateDetailRedirect({ params }: { params: { templateId: string } }) {
    redirect(`/diagram-sets/${params.templateId}`)
}
