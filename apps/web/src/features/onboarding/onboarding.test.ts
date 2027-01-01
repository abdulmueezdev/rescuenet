import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { GUIDED_PATHS } from '../home/guidedPaths'
import { FirstRunWalkthrough, WALKTHROUGH_STEPS } from './FirstRunWalkthrough'
import {
  WALKTHROUGH_STORAGE_KEY,
  isWalkthroughDismissed,
  markWalkthroughDismissed,
  resetWalkthroughDismissed,
} from './walkthroughStorage'

function createMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value)
    },
    removeItem: (key: string) => {
      map.delete(key)
    },
  }
}

describe('walkthroughStorage', () => {
  it('persists dismiss and reset using client-only localStorage key', () => {
    const store = createMemoryStorage()
    expect(isWalkthroughDismissed(store)).toBe(false)
    markWalkthroughDismissed(store)
    expect(store.getItem(WALKTHROUGH_STORAGE_KEY)).toBe('dismissed')
    expect(isWalkthroughDismissed(store)).toBe(true)
    resetWalkthroughDismissed(store)
    expect(isWalkthroughDismissed(store)).toBe(false)
  })

  it('degrades gracefully when localStorage throws', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
      removeItem: () => {
        throw new Error('blocked')
      },
    }
    expect(isWalkthroughDismissed(broken)).toBe(false)
    expect(() => markWalkthroughDismissed(broken)).not.toThrow()
    expect(() => resetWalkthroughDismissed(broken)).not.toThrow()
  })
})

describe('FirstRunWalkthrough & GUIDED_PATHS', () => {
  it('renders 3 dismissible walkthrough steps with concise copy', () => {
    expect(WALKTHROUGH_STEPS).toHaveLength(3)
    for (const step of WALKTHROUGH_STEPS) {
      expect(step.body.split(/\s+/).length).toBeLessThanOrEqual(40)
      expect(step.body).not.toContain('—')
    }
    const html = renderToStaticMarkup(createElement(FirstRunWalkthrough))
    expect(html).toContain('Step 1 of 3')
    expect(html).toContain('Skip tour')
    expect(html).toContain('Next step')
  })

  it('exposes exactly 3 guided paths with honest metadata pills and valid routes', () => {
    expect(GUIDED_PATHS).toHaveLength(3)
    expect(GUIDED_PATHS.map((p) => p.title)).toEqual([
      'Report an emergency',
      'Explore the network',
      'Learn a lab',
    ])
    for (const path of GUIDED_PATHS) {
      expect(path.to.startsWith('/')).toBe(true)
      expect(path.steps.length).toBeGreaterThan(0)
      expect(path.minutes).toContain('min')
      expect(path.level.length).toBeGreaterThan(0)
      expect(path.summary.split(/\s+/).length).toBeLessThanOrEqual(20)
      expect(path.summary).not.toContain('—')
    }
  })
})
