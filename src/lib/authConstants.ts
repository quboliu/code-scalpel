// Runtime-agnostic auth constants. Safe to import from middleware (edge runtime)
// — must not pull in any 'server-only' module.

export const TOKEN_COOKIE = 'cs_token'
export const CSRF_COOKIE = 'cs_csrf'
export const CSRF_HEADER = 'X-CSRF-Token'

// Theme preference ('dark' | 'light'). Read server-side in the root layout so
// <html> gets the .dark class on first paint — global, persistent across full
// reloads (the nav uses <a href>), and flash-free.
export const THEME_COOKIE = 'cs_theme'

// Cookie lifetime, in seconds. Matches the backend JWT default (JWT_EXPIRATION=24h).
export const SESSION_MAX_AGE = 60 * 60 * 24
