import { redirect } from 'next/navigation'

// 新建 codeset 已改为列表页浮窗（NewCodesetDialog）。保留本路由做兼容：
// 直达 URL 与 Cody 导航动作（/codesets/new）统一落到 ?new=1 自动开弹窗。
export default function NewCodesetRedirect() {
    redirect('/codesets?new=1')
}
