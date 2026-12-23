export const stagger = { initial: 'hidden', animate: 'shown', transition: { staggerChildren: 0.035 } } as const;

export const item = { hidden: { opacity: 0, y: 8 }, shown: { opacity: 1, y: 0 } };
