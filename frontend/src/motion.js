export const motionDurations = {
  quick: 0.16,
  standard: 0.22,
  deliberate: 0.28,
  progress: 0.55,
}

export const motionEasings = {
  enter: 'easeOut',
  exit: 'easeIn',
}

export const motionTransitions = {
  button: { duration: motionDurations.quick, ease: motionEasings.enter },
  indicator: { duration: motionDurations.standard, ease: motionEasings.enter },
  calendar: { duration: motionDurations.standard, ease: motionEasings.enter },
  enter: { duration: motionDurations.standard, ease: motionEasings.enter },
  exit: { duration: motionDurations.quick, ease: motionEasings.exit },
  progress: { duration: motionDurations.progress, ease: motionEasings.enter },
  list: { staggerChildren: 0.04 },
}

export const motionVariants = {
  page: {
    initial: { opacity: 0, y: 4 },
    animate: { opacity: 1, y: 0, transition: motionTransitions.enter },
    exit: { opacity: 0, y: -4, transition: motionTransitions.exit },
  },
  calendar: {
    initial: (direction = 1) => ({ opacity: 0, x: direction * 14 }),
    animate: { opacity: 1, x: 0, transition: motionTransitions.calendar },
    exit: (direction = 1) => ({
      opacity: 0,
      x: direction * -14,
      transition: motionTransitions.exit,
    }),
  },
  backdrop: {
    initial: { opacity: 0 },
    animate: { opacity: 1, transition: motionTransitions.enter },
    exit: { opacity: 0, transition: motionTransitions.exit },
  },
  modal: {
    initial: { opacity: 0, scale: 0.95 },
    animate: { opacity: 1, scale: 1, transition: motionTransitions.enter },
    exit: { opacity: 0, scale: 0.98, transition: motionTransitions.exit },
  },
  toast: {
    initial: { opacity: 0, x: 24 },
    animate: { opacity: 1, x: 0, transition: motionTransitions.enter },
    exit: { opacity: 0, x: 24, transition: motionTransitions.exit },
  },
  list: {
    initial: {},
    animate: { transition: motionTransitions.list },
  },
  listItem: {
    initial: { opacity: 0, y: 6 },
    animate: { opacity: 1, y: 0, transition: motionTransitions.enter },
    exit: { opacity: 0, y: -4, transition: motionTransitions.exit },
  },
  progress: {
    initial: { scaleX: 0 },
    animate: { scaleX: 1, transition: motionTransitions.progress },
  },
}

export const loadLayoutFeatures = () =>
  import('./motion-layout-features.js').then((module) => module.default)
