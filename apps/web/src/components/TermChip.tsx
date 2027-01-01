import { useId, useState } from 'react'
import { GLOSSARY_TERMS, type GlossaryTermKey } from '../lib/glossary'

export function TermChip({ term, label }: { term: GlossaryTermKey; label?: string }) {
  const [hoverOpen, setHoverOpen] = useState(false)
  const [focusOpen, setFocusOpen] = useState(false)
  const [pinnedOpen, setPinnedOpen] = useState(false)
  const tipId = useId()
  const open = hoverOpen || focusOpen || pinnedOpen

  return (
    <span className="term-chip-wrap">
      <button
        type="button"
        className="term-chip"
        aria-describedby={open ? tipId : undefined}
        aria-expanded={open}
        onMouseEnter={() => setHoverOpen(true)}
        onMouseLeave={() => setHoverOpen(false)}
        onFocus={() => setFocusOpen(true)}
        onBlur={() => {
          setFocusOpen(false)
          setPinnedOpen(false)
        }}
        onClick={() => setPinnedOpen((prev) => !prev)}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setHoverOpen(false)
            setFocusOpen(false)
            setPinnedOpen(false)
          }
        }}
      >
        <span>{label ?? term}</span>
        <span className="term-chip-mark" aria-hidden="true">
          ?
        </span>
      </button>
      <span id={tipId} role="tooltip" className="term-popover" hidden={!open}>
        <strong>{term}</strong>: {GLOSSARY_TERMS[term]}
      </span>
    </span>
  )
}

export function TermChipRow({
  terms,
  label = 'Plain-language network terms',
}: {
  terms: readonly GlossaryTermKey[]
  label?: string
}) {
  return (
    <fieldset className="term-chip-row" aria-label={label}>
      <span className="term-chip-row-label">Key terms</span>
      {terms.map((term) => (
        <TermChip key={term} term={term} />
      ))}
    </fieldset>
  )
}
