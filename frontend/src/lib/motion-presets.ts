import type { Transition, Variants } from "motion/react";

/** The admin's one easing: quick out, soft landing. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Parent of a dashboard's cards: reveals its children one after another. */
export const STAGGER_PARENT: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.08, delayChildren: 0.05 } },
};

/** One dashboard card arriving: fades in while rising 16px. */
export const RISE_IN: Variants = {
  hidden: { opacity: 0, y: 16 },
  shown: { opacity: 1, y: 0, transition: { duration: 0.5, ease: EASE_OUT } },
};

/** A card lifting a little under the pointer, so it reads as something to open. */
export const LIFT_ON_HOVER = { y: -3 } as const;

export const LIFT_TRANSITION: Transition = { duration: 0.2, ease: EASE_OUT };

/** A highlight sliding between menu entries (rail icon, active panel item). */
export const SLIDE_TRANSITION: Transition = { duration: 0.3, ease: EASE_OUT };

/** Menu list revealing its entries one after another. */
export const MENU_STAGGER: Variants = {
  hidden: {},
  shown: { transition: { staggerChildren: 0.03 } },
};

/** One menu entry arriving from the left. */
export const MENU_ITEM_IN: Variants = {
  hidden: { opacity: 0, x: -8 },
  shown: { opacity: 1, x: 0, transition: { duration: 0.25, ease: EASE_OUT } },
};

/** The module panel swapping contents; its entries reuse MENU_ITEM_IN's variant names. */
export const PANEL_SWAP: Variants = {
  hidden: { opacity: 0, x: -8 },
  shown: { opacity: 1, x: 0, transition: { duration: 0.2, ease: EASE_OUT, staggerChildren: 0.02 } },
  exit: { opacity: 0, x: 8, transition: { duration: 0.12 } },
};
