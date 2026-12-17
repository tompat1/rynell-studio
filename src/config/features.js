/**
 * Feature flags for studio.rynell.org
 * Keep commerce (Shop, Cart, Checkout, Account sign-up, Deluxe plans) and AI Studio hidden while false.
 */
export const ENABLE_COMMERCE = false;

// AI Studio is a build-time flag: set ENABLE_AI_STUDIO=true in .env (or the build
// environment) and rebuild. Vite replaces __ENABLE_AI_STUDIO__ with a literal (see vite.config.js).
export const ENABLE_AI_STUDIO = __ENABLE_AI_STUDIO__;
