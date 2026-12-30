import { useReducedMotion } from 'motion/react'
import type { Transition, Variants } from 'motion/react'
import { useEffect, useRef, useState } from 'react'

/**
 * Liquid glass motion system: fluid spring bounce with reduced-motion support.
 */
export const CALM_EASE = [0.16, 1, 0.3, 1] as const

export const CALM_DURATION = {
  fast: 0.18,
  base: 0.32,
  slow: 0.45,
} as const

export const liquidSpring: Transition = {
  type: 'spring',
  stiffness: 320,
  damping: 20,
  mass: 0.85,
}

export const liquidSnapSpring: Transition = {
  type: 'spring',
  stiffness: 420,
  damping: 22,
  mass: 0.7,
}

export const calmTransition = (
  duration: number = CALM_DURATION.base
): Transition => ({
  type: 'tween',
  ease: CALM_EASE,
  duration,
})

export const staggerContainerVariants: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.04,
      delayChildren: 0.05,
    },
  },
}

export const cardRiseVariants: Variants = {
  hidden: {
    opacity: 0,
    y: 14,
    scale: 0.965,
  },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 255, damping: 24 },
  },
}

export const drawerBackdropVariants: Variants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: calmTransition(0.22),
  },
  exit: {
    opacity: 0,
    transition: calmTransition(0.18),
  },
}

export const drawerPanelVariants: Variants = {
  hidden: { x: '100%' },
  visible: {
    x: 0,
    transition: liquidSpring,
  },
  exit: {
    x: '100%',
    transition: calmTransition(0.22),
  },
}

export const todayRowVariants: Variants = {
  hidden: { opacity: 0, y: 12, scale: 0.97 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: liquidSpring,
  },
  exit: {
    opacity: 0,
    height: 0,
    paddingTop: 0,
    paddingBottom: 0,
    transition: calmTransition(0.24),
  },
}

export const pageTransitionVariants: Variants = {
  initial: {
    opacity: 0,
    y: 22,
    scale: 0.99,
  },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: liquidSpring,
  },
  exit: {
    opacity: 0,
    y: -10,
    scale: 0.985,
    transition: calmTransition(0.16),
  },
}

export const hoverLiftMotion = {
  whileHover: { y: -3, scale: 1.01 },
  transition: liquidSnapSpring,
} as const

export const kanbanLayoutTransition: Transition = liquidSpring

interface CountUpNumberProps {
  value: number
  format?: (n: number) => string
}

/**
 * Counts up once on initial mount (450ms). Respects reduced motion.
 */
export function CountUpNumber({
  value,
  format = (n) => String(Math.round(n)),
}: CountUpNumberProps) {
  const prefersReduced = useReducedMotion()
  const hasAnimatedRef = useRef(false)
  const [displayValue, setDisplayValue] = useState(() =>
    prefersReduced ? value : 0
  )

  useEffect(() => {
    if (prefersReduced || hasAnimatedRef.current) {
      setDisplayValue(value)
      return
    }

    hasAnimatedRef.current = true
    const startTime = performance.now()
    const durationMs = CALM_DURATION.slow * 1000
    let rafId = 0

    const tick = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(1, elapsed / durationMs)
      const eased = 1 - Math.pow(1 - progress, 4)
      setDisplayValue(value * eased)

      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick)
      } else {
        setDisplayValue(value)
      }
    }

    rafId = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(rafId)
  }, [value, prefersReduced])

  return format(displayValue)
}

