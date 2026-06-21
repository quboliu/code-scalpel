import { redirect } from 'next/navigation'

// task 202605200632-unify-skill-set: 「分析模板」已并入统一的「SKILL集」。
// 旧路由保留并永久重定向到 /skills，避免历史书签失效；HF 视觉面由 /skills 承载。
export default function AnalysisTemplatesPage() {
    redirect('/skills')
}
