/** @type {import('tailwindcss').Config} */
module.exports = {
  // 让 `dark:` 修饰符跟 useGraphTheme 注入到 <html> 上的 data-theme="dark-luxury" 联动
  // —— 这样图谱模块的 V2 组件可以用 dark:border-border/40 vs border-border 表达两套主题
  darkMode: ['class', '[data-theme="dark-luxury"]'],
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        // Draw UI 视觉对齐 ai-draw-nexus：在 shadcn 默认 token 之外补一组
        // brand-soft / brand-hover / brand-active + surface 三色阶。
        // 仅 draw 模块的子组件会用到这些类；其他模块继续走 shadcn 默认 token。
        'brand-soft': '#f1f5f9',
        'brand-hover': '#5753d0',
        'brand-active': '#4440bf',
        surface: {
          lowest: 'var(--color-surface-lowest)',
          low: 'var(--color-surface-low)',
          high: 'var(--color-surface-high)',
        },
        // Dark Luxury 节点配色（结构图 13 + 知识图 5）。
        // 仅在 [data-theme="dark-luxury"] 子树下绑定真实值；
        // 亮色主题下访问这些类的样式会落到 fallback（透明），不影响其他页面。
        node: {
          file: 'var(--color-node-file)',
          function: 'var(--color-node-function)',
          class: 'var(--color-node-class)',
          module: 'var(--color-node-module)',
          concept: 'var(--color-node-concept)',
          config: 'var(--color-node-config)',
          document: 'var(--color-node-document)',
          service: 'var(--color-node-service)',
          table: 'var(--color-node-table)',
          endpoint: 'var(--color-node-endpoint)',
          pipeline: 'var(--color-node-pipeline)',
          schema: 'var(--color-node-schema)',
          resource: 'var(--color-node-resource)',
          article: 'var(--color-node-article)',
          entity: 'var(--color-node-entity)',
          topic: 'var(--color-node-topic)',
          claim: 'var(--color-node-claim)',
          source: 'var(--color-node-source)',
        },
        // 暖白 / 金棕文本与边框 token，供 dark-luxury 子树使用
        luxury: {
          text: 'var(--color-text-primary)',
          'text-secondary': 'var(--color-text-secondary)',
          'text-muted': 'var(--color-text-muted)',
          accent: 'var(--color-accent)',
          'accent-dim': 'var(--color-accent-dim)',
          'accent-bright': 'var(--color-accent-bright)',
          panel: 'var(--color-panel)',
          elevated: 'var(--color-elevated)',
          surface: 'var(--color-surface)',
          root: 'var(--color-root)',
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
      fontFamily: {
        sans: [
          '"Inter Variable"',
          '"Inter"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"PingFang SC"',
          '"Hiragino Sans GB"',
          '"Microsoft YaHei"',
          '"Noto Sans SC"',
          '"Source Han Sans SC"',
          'sans-serif',
          '"Apple Color Emoji"',
          '"Segoe UI Emoji"',
          '"Segoe UI Symbol"',
          '"Noto Color Emoji"',
        ],
        mono: [
          '"Maple Mono"',
          '"Source Code Pro"',
          '"Fira Code"',
          '"JetBrains Mono"',
          '"Noto Sans Mono CJK SC"',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'ui-monospace',
          'SFMono-Regular',
          'monospace',
        ],
        serif: [
          '"DM Serif Display"',
          '"Noto Serif SC"',
          '"Noto Serif CJK SC"',
          '"Songti SC"',
          '"STSong"',
          '"SimSun"',
          'Georgia',
          '"Times New Roman"',
          'serif',
        ],
      },
      boxShadow: {
        'hf': '0 1px 3px rgba(0,0,0,0.06), 0 1px 2px rgba(0,0,0,0.03)',
        'hf-hover': '0 8px 25px -5px rgba(0,0,0,0.1), 0 4px 10px -5px rgba(0,0,0,0.04)',
        'hf-lg': '0 10px 40px -10px rgba(0,0,0,0.12)',
        'glow-accent': '0 0 20px var(--glow-accent)',
        'glow-accent-strong': '0 0 24px var(--glow-accent-strong)',
        // Draw UI: 与 ai-draw-nexus 三档 soft elevation 对齐
        soft: '0 20px 40px rgba(0,0,0,0.04), 0 1px 3px rgba(0,0,0,0.02)',
        strong: '0 30px 60px rgba(0,0,0,0.08), 0 8px 24px rgba(0,0,0,0.04)',
        float: '0 24px 50px rgba(0,0,0,0.12), 0 10px 22px rgba(0,0,0,0.06)',
      },
    },
  },
  plugins: [require('tailwindcss-animate'), require('@tailwindcss/typography')],
}
