import {
  CalendarCheck,
  FileSignature,
  IndianRupee,
  PhoneCall,
  Sparkles,
  TrendingUp,
} from 'lucide-react'
import { motion, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import { CALM_DURATION, calmTransition } from '@/lib/motion'

const MINI_STAGES = [
  { label: '#1 Start', color: '#1CC8D8' },
  { label: '#4 Scheduled Demo', color: '#F97316' },
  { label: '#6 MOU Signing', color: '#F43F5E' },
  { label: '#7 Closed / Pilot Live', color: '#10B981' },
]

const MINI_PLANS = [
  { name: 'Pro Flagship', price: '₹2,49,999' },
  { name: 'University Enterprise', price: '₹4,50,000' },
  { name: 'Growth', price: '₹1,79,999' },
  { name: 'Starter', price: '₹99,999' },
]

interface LoginInteractiveBgProps {
  offset: { x: number; y: number }
}

export function LoginInteractiveBg({ offset }: LoginInteractiveBgProps) {
  const prefersReduced = useReducedMotion()
  const [stageIdx, setStageIdx] = useState(1)
  const [planIdx, setPlanIdx] = useState(0)
  const [callsCount, setCallsCount] = useState(18)
  const [demosCount, setDemosCount] = useState(6)
  const [mouSigned, setMouSigned] = useState(false)

  const currentStage = MINI_STAGES[stageIdx]!
  const currentPlan = MINI_PLANS[planIdx]!

  const parallaxX = prefersReduced ? 0 : offset.x * 14
  const parallaxY = prefersReduced ? 0 : offset.y * 14

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden">
      {/* Concentric orbital rings with expand entrance + cursor parallax */}
      <motion.div
        initial={{ scale: 0.72, opacity: 0 }}
        animate={{ scale: 1, opacity: 1, x: parallaxX * 0.4, y: parallaxY * 0.4 }}
        transition={calmTransition(0.5)}
        className="absolute inset-0 flex items-center justify-center"
      >
        <div className="h-[460px] w-[460px] rounded-full border border-foreground/[0.05]" />
        <div className="absolute h-[680px] w-[680px] rounded-full border border-foreground/[0.04]" />
        <div className="absolute h-[920px] w-[920px] rounded-full border border-foreground/[0.025]" />
      </motion.div>

      {/* Interactive Floating CRM Widgets (Desktop & Tablet) */}
      <motion.div
        animate={{ x: parallaxX, y: parallaxY }}
        transition={calmTransition(CALM_DURATION.base)}
        className="relative mx-auto hidden h-full max-w-6xl md:block"
      >
        {/* 1. Mini Pipeline Stage Cycler (Top Left) */}
        <motion.button
          type="button"
          initial={{ opacity: 0, x: -40, y: -20, scale: 0.8 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          transition={{ ...calmTransition(0.45), delay: 0.08 }}
          drag={!prefersReduced}
          dragSnapToOrigin
          whileHover={{ scale: 1.04, y: -3 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => setStageIdx((i) => (i + 1) % MINI_STAGES.length)}
          title="Click to advance deal stage (or drag me!)"
          className="pointer-events-auto absolute left-8 top-24 w-56 rounded-[18px] border border-white/80 bg-card/80 p-3.5 text-left shadow-[0_12px_32px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 cursor-pointer"
        >
          <div className="flex items-center justify-between text-[11px] text-muted-foreground">
            <span>Pipeline · Tap to move</span>
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: currentStage.color }}
            />
          </div>
          <p className="mt-1 truncate text-[13px] font-bold text-foreground">
            SRM Institute
          </p>
          <span
            className="mt-2 inline-flex items-center gap-1.5 rounded-[8px] px-2 py-0.5 text-[11px] font-semibold text-white"
            style={{ backgroundColor: currentStage.color }}
          >
            {currentStage.label}
          </span>
        </motion.button>

        {/* 2. Live Call Counter Chip (Top Right) */}
        <motion.button
          type="button"
          initial={{ opacity: 0, x: 40, y: -20, scale: 0.8 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          transition={{ ...calmTransition(0.45), delay: 0.14 }}
          drag={!prefersReduced}
          dragSnapToOrigin
          whileHover={{ scale: 1.05, y: -3 }}
          whileTap={{ scale: 0.95 }}
          onClick={() => setCallsCount((c) => c + 1)}
          title="Click to log a mock call"
          className="pointer-events-auto absolute right-10 top-24 flex items-center gap-3 rounded-[18px] border border-white/80 bg-card/80 px-4 py-3 text-left shadow-[0_12px_32px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
            <PhoneCall size={17} strokeWidth={1.75} />
          </div>
          <div>
            <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Calls today · Tap +1
            </p>
            <p className="text-[15px] font-bold text-foreground tabular-nums">
              {callsCount} / 45 logged
            </p>
          </div>
        </motion.button>

        {/* 3. Interactive Plan Value Pill (Bottom Left) */}
        <motion.button
          type="button"
          initial={{ opacity: 0, x: -40, y: 24, scale: 0.8 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          transition={{ ...calmTransition(0.45), delay: 0.2 }}
          drag={!prefersReduced}
          dragSnapToOrigin
          whileHover={{ scale: 1.04, y: -3 }}
          whileTap={{ scale: 0.96 }}
          onClick={() => setPlanIdx((p) => (p + 1) % MINI_PLANS.length)}
          title="Click to cycle Campus Plans"
          className="pointer-events-auto absolute bottom-20 left-12 flex items-center gap-3 rounded-[18px] border border-white/80 bg-card/80 px-4 py-3 text-left shadow-[0_12px_32px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 cursor-pointer"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-[10px] bg-primary/15 text-primary">
            <IndianRupee size={17} strokeWidth={1.75} />
          </div>
          <div>
            <p className="text-[11px] text-muted-foreground">
              {currentPlan.name} · Tap to switch
            </p>
            <p className="text-[15px] font-bold text-foreground tabular-nums">
              {currentPlan.price}
            </p>
          </div>
        </motion.button>

        {/* 4. Interactive MOU & Demo Chips (Bottom Right) */}
        <motion.div
          initial={{ opacity: 0, x: 40, y: 24, scale: 0.8 }}
          animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
          transition={{ ...calmTransition(0.45), delay: 0.26 }}
          className="absolute bottom-20 right-12 flex flex-col items-end gap-3"
        >
          <motion.button
            type="button"
            drag={!prefersReduced}
            dragSnapToOrigin
            whileHover={{ scale: 1.05, y: -2 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setDemosCount((d) => d + 1)}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/80 bg-card/80 px-4 py-2 text-[12px] font-semibold text-foreground shadow-[0_10px_24px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 cursor-pointer"
          >
            <CalendarCheck size={16} strokeWidth={1.75} className="text-primary" />
            <span className="tabular-nums">{demosCount} Demos Booked</span>
          </motion.button>

          <motion.button
            type="button"
            drag={!prefersReduced}
            dragSnapToOrigin
            whileHover={{ scale: 1.05, y: -2 }}
            whileTap={{ scale: 0.95 }}
            onClick={() => setMouSigned((s) => !s)}
            className="pointer-events-auto flex items-center gap-2.5 rounded-full border border-white/80 bg-card/80 px-4 py-2 text-[12px] font-semibold text-foreground shadow-[0_10px_24px_rgba(15,23,42,0.06)] backdrop-blur-xl dark:border-white/10 cursor-pointer"
          >
            <FileSignature
              size={16}
              strokeWidth={1.75}
              className={mouSigned ? 'text-emerald-500' : 'text-primary'}
            />
            <span>{mouSigned ? 'MOU Signed ✓' : 'MOU Ready · Tap to sign'}</span>
          </motion.button>
        </motion.div>

        {/* 5. Playful Floating Mini Badges */}
        <motion.div
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...calmTransition(0.45), delay: 0.32 }}
          drag={!prefersReduced}
          dragSnapToOrigin
          whileHover={{ scale: 1.1, rotate: -4 }}
          className="pointer-events-auto absolute left-28 top-1/2 -translate-y-1/2 hidden xl:flex items-center gap-1.5 rounded-full border border-white/80 bg-card/75 px-3 py-1.5 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur-lg dark:border-white/10 cursor-grab active:cursor-grabbing"
        >
          <TrendingUp size={14} strokeWidth={1.75} className="text-emerald-500" />
          <span>+28% Conversion</span>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.7 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ ...calmTransition(0.45), delay: 0.36 }}
          drag={!prefersReduced}
          dragSnapToOrigin
          whileHover={{ scale: 1.1, rotate: 4 }}
          className="pointer-events-auto absolute right-24 top-1/2 -translate-y-1/2 hidden xl:flex items-center gap-1.5 rounded-full border border-white/80 bg-card/75 px-3 py-1.5 text-[11px] font-semibold text-foreground shadow-sm backdrop-blur-lg dark:border-white/10 cursor-grab active:cursor-grabbing"
        >
          <Sparkles size={14} strokeWidth={1.75} className="text-primary" />
          <span>Drag or tap widgets</span>
        </motion.div>
      </motion.div>
    </div>
  )
}
