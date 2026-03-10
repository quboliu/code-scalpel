/** @type {import('tailwindcss').Config} */
module.exports = {
    content: [
        './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
        './src/components/**/*.{js,ts,jsx,tsx,mdx}',
        './src/app/**/*.{js,ts,jsx,tsx,mdx}',
    ],
    theme: {
        extend: {
            colors: {
                primary: {
                    50: '#faf5ee',
                    100: '#f2e6d6',
                    200: '#e8d1af',
                    300: '#d9b680',
                    400: '#c99852',
                    500: '#b57b34',
                    600: '#9d6328',
                    700: '#7f4f23',
                    800: '#694220',
                    900: '#57371d',
                    950: '#2e1b0f',
                },
            },
        },
    },
    plugins: [],
}
