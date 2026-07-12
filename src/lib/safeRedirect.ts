/**
 * safeRedirect —— 登录后跳转目标的白名单校验（task 202607120521 / 架构评审 R3）。
 *
 * 背景（已亲验，真实 Playwright 浏览器 + 真实 admin 登录）：
 * 登录页原本是 `const redirect = searchParams.get('redirect') || '/codesets'`，成功后直接
 * `window.location.href = redirect`，对 redirect **零校验**。于是：
 *
 *   login?redirect=javascript:alert(document.domain)
 *     → dialog 真的弹出，document.domain = "localhost" —— **脚本在本源执行**。
 *       这不是普通的开放重定向，是**认证后触发的反射型 XSS**。
 *
 *   login?redirect=https://attacker.example/PWNED
 *     → 登录成功后浏览器真的对该 URL 发起了顶层导航 —— 开放重定向，可用于钓鱼。
 *
 * 放大因素：`cs_csrf` cookie 非 HttpOnly（JS 可读），所以这个 XSS 能自带 CSRF token 发同源
 * 写请求，把 CSRF 双提交防护一并绕过——HttpOnly 的 cs_token 挡不住它的实际危害。
 *
 * 本模块只放行**站内相对路径**。注意那三条 reject 分支不是凑数的：
 *   - `//evil.com`  是协议相对 URL，浏览器当作 https://evil.com 处理 → 外跳
 *   - `/\evil.com`  多数浏览器把 `\` 规范化成 `/`，等价于上一条 → 外跳
 *   - `javascript:` / `data:` / `vbscript:` 等伪协议 → 本源执行脚本
 * 只检查「以 / 开头」是**不够**的，前两条正是绕过它的经典手法。
 */

/** 登录后的默认落点。校验不通过时一律回退到这里。 */
export const DEFAULT_REDIRECT = '/codesets'

/**
 * 把不可信的 redirect 参数收敛成一个安全的站内路径。
 *
 * @param raw 来自 URL query 的原始值（可能是攻击者构造的任意字符串）
 * @returns 一个保证以单个 `/` 开头的站内相对路径；任何可疑输入都回退到 DEFAULT_REDIRECT
 */
export function safeRedirect(raw: string | null | undefined): string {
    if (!raw) return DEFAULT_REDIRECT

    // 先剥掉首尾空白与控制字符：`\tjavascript:alert(1)` 这类夹带在很多解析器里能生效。
    // eslint-disable-next-line no-control-regex
    const value = raw.trim().replace(/[\u0000-\u001F\u007F]/g, '')
    if (!value) return DEFAULT_REDIRECT

    // 必须是绝对路径形式的站内路径。
    if (!value.startsWith('/')) return DEFAULT_REDIRECT

    // `//host` 协议相对 URL、`/\host` 反斜杠变体 —— 两者都会被浏览器解析成外部域。
    if (value.startsWith('//') || value.startsWith('/\\')) return DEFAULT_REDIRECT

    // 保险起见再拦一道伪协议。理论上前面「必须以 / 开头」已经挡住了 `javascript:`，
    // 但这一层是纵深防御：将来若有人放宽了上面的规则，这里仍然兜得住。
    if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return DEFAULT_REDIRECT

    return value
}
