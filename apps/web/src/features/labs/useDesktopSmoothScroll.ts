import Lenis from 'lenis'
import { useEffect } from 'react'

export interface SpikeTelemetry {
  lenisActive: boolean
  gsapTweensCreated: number
  gsapTargets: string[]
}

declare global {
  interface Window {
    __RESCUENET_SPIKE__?: SpikeTelemetry
  }
}

export function getSpikeTelemetry(): SpikeTelemetry {
  if (!window.__RESCUENET_SPIKE__) {
    window.__RESCUENET_SPIKE__ = {
      lenisActive: false,
      gsapTweensCreated: 0,
      gsapTargets: [],
    }
  }
  return window.__RESCUENET_SPIKE__
}

function isDesktopMotionEligible(): boolean {
  if (typeof window === 'undefined') return false
  const fineDesktop = window.matchMedia('(pointer: fine) and (min-width: 1025px)').matches
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const hasTouch = 'ontouchstart' in window && navigator.maxTouchPoints > 0
  return fineDesktop && !reduced && !hasTouch
}

/**
 * SPIKE ONLY (DO-NOT-MERGE): desktop-only Lenis smooth scroll scoped to /labs/:lesson.
 * Disabled on touch devices, viewports <= 1024px, and prefers-reduced-motion: reduce.
 */
export function useDesktopSmoothScroll(enabled: boolean) {
  useEffect(() => {
    const telemetry = getSpikeTelemetry()
    if (!enabled) {
      telemetry.lenisActive = false
      return
    }

    const desktopQuery = window.matchMedia('(pointer: fine) and (min-width: 1025px)')
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
    let lenis: Lenis | null = null
    let rafId = 0

    const stop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId)
        rafId = 0
      }
      if (lenis) {
        lenis.destroy()
        lenis = null
      }
      telemetry.lenisActive = false
    }

    const start = () => {
      if (lenis || !isDesktopMotionEligible()) {
        stop()
        return
      }
      lenis = new Lenis({
        lerp: 0.12,
        smoothWheel: true,
        syncTouch: false,
        anchors: true,
      })
      telemetry.lenisActive = true
      const loop = (time: number) => {
        if (!lenis) return
        lenis.raf(time)
        rafId = requestAnimationFrame(loop)
      }
      rafId = requestAnimationFrame(loop)
    }

    const handleHashChange = () => {
      const id = window.location.hash.replace(/^#/, '')
      if (!id) return
      const target = document.getElementById(id)
      if (target && lenis) {
        lenis.scrollTo(target, { immediate: true })
      }
    }

    const handleChange = () => {
      if (isDesktopMotionEligible()) start()
      else stop()
    }

    start()
    desktopQuery.addEventListener('change', handleChange)
    motionQuery.addEventListener('change', handleChange)
    window.addEventListener('hashchange', handleHashChange)

    return () => {
      desktopQuery.removeEventListener('change', handleChange)
      motionQuery.removeEventListener('change', handleChange)
      window.removeEventListener('hashchange', handleHashChange)
      stop()
      window.scrollTo(0, 0)
    }
  }, [enabled])
}
