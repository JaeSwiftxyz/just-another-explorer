/** True when the person asked for less motion, or there is no way to ask (server render). */
export const stillMotion = () => typeof window === 'undefined' || (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true);
