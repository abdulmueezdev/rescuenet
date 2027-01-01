import { useEffect, useRef, useState } from 'react'
import { StatusBadge } from '../../components/StatusBadge'
import {
  isWalkthroughDismissed,
  markWalkthroughDismissed,
  resetWalkthroughDismissed,
} from './walkthroughStorage'

export const WALKTHROUGH_STEPS = [
  {
    title: 'Start an isolated session',
    body: 'Launch your own browser exercise. Nothing leaves your computer and no real alerts are sent.',
  },
  {
    title: 'Follow the Next-action card',
    body: 'Every screen names your next real step with one black primary button above the fold.',
  },
  {
    title: 'Test links and inspect labs',
    body: 'Disable cables in Network or step through six guided labs to see how routes react.',
  },
] as const

export function FirstRunWalkthrough() {
  const [dismissed, setDismissed] = useState(() => isWalkthroughDismissed())
  const [index, setIndex] = useState(0)
  const rootRef = useRef<HTMLElement>(null)

  function dismiss() {
    markWalkthroughDismissed()
    setDismissed(true)
  }

  function replay() {
    resetWalkthroughDismissed()
    setIndex(0)
    setDismissed(false)
  }

  useEffect(() => {
    if (dismissed) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return
      if (rootRef.current?.contains(document.activeElement)) {
        event.preventDefault()
        markWalkthroughDismissed()
        setDismissed(true)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [dismissed])

  if (dismissed) {
    return (
      <div className="walkthrough-collapsed wrap">
        <button type="button" className="btn-sm btn-ghost" onClick={replay}>
          Replay quick tour
        </button>
      </div>
    )
  }

  const step = WALKTHROUGH_STEPS[index]
  const last = index === WALKTHROUGH_STEPS.length - 1

  return (
    <section
      ref={rootRef}
      className="walkthrough-banner panel wrap"
      aria-label="First-run walkthrough"
    >
      <div className="walkthrough-head">
        <div className="walkthrough-title-group">
          <StatusBadge label={`Step ${index + 1} of ${WALKTHROUGH_STEPS.length}`} tone="info" glyph="route" />
          <h2 className="walkthrough-heading">Quick tour: {step.title}</h2>
        </div>
        <button type="button" className="btn-sm btn-ghost" onClick={dismiss}>
          Skip tour
        </button>
      </div>
      <p className="text-pretty walkthrough-body">{step.body}</p>
      <div className="walkthrough-controls">
        <fieldset className="walkthrough-dots" aria-label="Quick tour steps">
          {WALKTHROUGH_STEPS.map((item, stepIndex) => (
            <button
              key={item.title}
              type="button"
              className={stepIndex === index ? 'btn-sm walkthrough-dot current' : 'btn-sm walkthrough-dot'}
              aria-label={`Tour step ${stepIndex + 1}: ${item.title}`}
              aria-current={stepIndex === index ? 'step' : undefined}
              onClick={() => setIndex(stepIndex)}
            >
              {stepIndex + 1}
            </button>
          ))}
        </fieldset>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="btn-sm btn-secondary"
            disabled={index === 0}
            onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
          >
            Previous
          </button>
          {last ? (
            <button type="button" className="btn-sm primary" onClick={dismiss}>
              Done
            </button>
          ) : (
            <button
              type="button"
              className="btn-sm primary"
              onClick={() => setIndex((prev) => Math.min(WALKTHROUGH_STEPS.length - 1, prev + 1))}
            >
              Next step
            </button>
          )}
        </div>
      </div>
    </section>
  )
}
