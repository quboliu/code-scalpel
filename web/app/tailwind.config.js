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
                    50: '#edfcfc',
                    100: '#d3f5f6',
                    200: '#acecef',
                    300: '#72dce1',
                    400: '#2fc4cb',
                    500: '#0ea2aa',
                    600: '#007f86',
                    700: '#00666c',
                    800: '#045257',
                    900: '#0b4347',
                    950: '#022b2e',
                },
            },
        },
    },
    plugins: [],
}
