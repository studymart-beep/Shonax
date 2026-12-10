/**
 * Tailwind CSS v4 for the Webpack pipeline.
 *
 * The project also ships the Turbopack loader rule in next.config.ts for
 * platforms with native Turbopack bindings. Webpack reads this PostCSS config
 * instead, which keeps the project buildable where Turbopack is unavailable
 * (for example Android/arm64).
 */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
