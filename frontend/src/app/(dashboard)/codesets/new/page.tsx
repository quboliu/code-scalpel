import { redirect } from 'next/navigation'

// 新建 codeset 已改为列表页浮窗（NewCodesetDialog）。保留本路由做兼容：
// 直达 URL 与 Cody 导航动作（/codesets/new）统一落到 ?new=1 自动开弹窗。
// 注意：这里刻意使用服务端 redirect()（307 临时跳转），不可改成 permanentRedirect
// 或客户端跳转——本路由只是过渡入口，永久化会让浏览器/搜索引擎缓存错误语义。
export default function NewCodesetRedirect() {
    redirect('/codesets?new=1')
}
