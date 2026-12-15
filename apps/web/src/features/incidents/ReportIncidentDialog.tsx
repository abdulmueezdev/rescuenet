import { useState } from 'react'
import { ModalDialog } from '../../components/ModalDialog'
import { StateNotice } from '../../components/StateNotice'
import {
  ApiError,
  type DepartmentId,
  type IncidentDetail,
  type IncidentType,
  type ReportPayload,
  describeApiError,
  reportIncident,
} from '../../lib/api'
import { useSession } from '../session/SessionContext'

const TYPES: readonly { value: IncidentType; label: string }[] = [
  { value: 'medical', label: 'Medical' },
  { value: 'fire', label: 'Fire' },
  { value: 'security', label: 'Security' },
  { value: 'disaster', label: 'Disaster' },
]

const SITES: readonly { value: DepartmentId; label: string }[] = [
  { value: 'hospital', label: 'Hospital' },
  { value: 'police', label: 'Police' },
  { value: 'fire', label: 'Fire' },
  { value: 'rescue', label: 'Rescue' },
]

export function ReportIncidentDialog({
  open,
  onClose,
  onCreated,
}: {
  open: boolean
  onClose: () => void
  onCreated: (incident: IncidentDetail) => void
}) {
  const { session, acquireKey, settleKey, handleAuthError, invalidateSessionData } = useSession()
  const [type, setType] = useState<IncidentType>('medical')
  const [site, setSite] = useState<DepartmentId>('hospital')
  const [affectedText, setAffectedText] = useState('4')
  const [immediateDanger, setImmediateDanger] = useState(false)
  const [hazardActive, setHazardActive] = useState(false)
  const [infrastructureBlocked, setInfrastructureBlocked] = useState(false)
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [uncertainRetry, setUncertainRetry] = useState(false)

  function buildValidatedPayload(): ReportPayload | null {
    const errors: Record<string, string> = {}
    const trimmedCount = affectedText.trim()
    const countNum = Number(trimmedCount)
    if (
      !/^\d+$/.test(trimmedCount) ||
      !Number.isSafeInteger(countNum) ||
      countNum < 0 ||
      countNum > 100
    ) {
      errors.affected = 'Affected count must be a whole number from 0 to 100.'
    }
    if (description.includes('\u0000')) {
      errors.description = 'Description cannot contain null characters.'
    } else if (description.length > 200) {
      errors.description = 'Description must be 200 characters or fewer.'
    }
    setFieldErrors(errors)
    if (Object.keys(errors).length > 0) return null

    const trimmedDesc = description.trim()
    return {
      type,
      site,
      affected_count: countNum,
      immediate_danger: immediateDanger,
      hazard_active: hazardActive,
      infrastructure_blocked: infrastructureBlocked,
      ...(trimmedDesc ? { description: trimmedDesc } : {}),
    }
  }

  async function submitForm(event?: React.FormEvent) {
    event?.preventDefault()
    if (!session || submitting) return
    setSubmitError(null)
    const payload = buildValidatedPayload()
    if (!payload) return

    setSubmitting(true)
    const slot = 'incident:report'
    const { key } = acquireKey(slot, payload)
    try {
      const created = await reportIncident(payload, session.csrf_token, key)
      settleKey(slot)
      setUncertainRetry(false)
      await invalidateSessionData(true)
      onClose()
      onCreated(created)
    } catch (err) {
      if (handleAuthError(err)) return
      if (err instanceof ApiError && err.isUncertain()) {
        setUncertainRetry(true)
        setSubmitError(
          `${describeApiError(err)} Retry the same report to avoid creating duplicates.`,
        )
      } else {
        settleKey(slot)
        setUncertainRetry(false)
        setSubmitError(describeApiError(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  const errorList = Object.values(fieldErrors)

  return (
    <ModalDialog
      open={open}
      title="Report emergency"
      onClose={() => {
        if (!submitting) onClose()
      }}
    >
      <form onSubmit={(e) => void submitForm(e)} className="stack-md" noValidate>
        <StateNotice
          kind="info"
          title="Classroom simulation input notice"
          message="Enter fictional training parameters only. Do not include real patient details, phone numbers, or real emergency addresses."
        />

        {errorList.length > 0 && (
          <div className="state-notice state-error" role="alert">
            <div className="state-notice-copy">
              <p className="state-notice-title">Fix the highlighted fields</p>
              <ul className="error-summary-list">
                {errorList.map((msg) => (
                  <li key={msg}>{msg}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {submitError && (
          <StateNotice
            kind="error"
            title="Report submission failed"
            message={submitError}
            action={
              uncertainRetry ? (
                <button type="button" className="btn-sm primary" onClick={() => void submitForm()}>
                  Retry same request
                </button>
              ) : undefined
            }
          />
        )}

        <div className="form-grid">
          <div className="field">
            <label htmlFor="report-type">Incident type</label>
            <select
              id="report-type"
              value={type}
              onChange={(e) => {
                setType(e.target.value as IncidentType)
                setUncertainRetry(false)
              }}
            >
              {TYPES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="report-site">Site</label>
            <select
              id="report-site"
              value={site}
              onChange={(e) => {
                setSite(e.target.value as DepartmentId)
                setUncertainRetry(false)
              }}
            >
              {SITES.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label htmlFor="report-affected">Affected count (0 to 100)</label>
            <input
              id="report-affected"
              type="text"
              inputMode="numeric"
              value={affectedText}
              onChange={(e) => {
                setAffectedText(e.target.value)
                setFieldErrors((prev) => {
                  const next = { ...prev }
                  delete next.affected
                  return next
                })
                setUncertainRetry(false)
              }}
              aria-invalid={Boolean(fieldErrors.affected)}
              aria-describedby={fieldErrors.affected ? 'report-affected-err' : undefined}
            />
            {fieldErrors.affected && (
              <p id="report-affected-err" className="field-error">
                {fieldErrors.affected}
              </p>
            )}
          </div>
        </div>

        <fieldset className="checkbox-group">
          <legend>Risk indicators</legend>
          <label className="checkbox-row" htmlFor="report-danger">
            <input
              id="report-danger"
              type="checkbox"
              checked={immediateDanger}
              onChange={(e) => {
                setImmediateDanger(e.target.checked)
                setUncertainRetry(false)
              }}
            />
            <span>Immediate danger</span>
          </label>
          <label className="checkbox-row" htmlFor="report-hazard">
            <input
              id="report-hazard"
              type="checkbox"
              checked={hazardActive}
              onChange={(e) => {
                setHazardActive(e.target.checked)
                setUncertainRetry(false)
              }}
            />
            <span>Active hazard</span>
          </label>
          <label className="checkbox-row" htmlFor="report-blocked">
            <input
              id="report-blocked"
              type="checkbox"
              checked={infrastructureBlocked}
              onChange={(e) => {
                setInfrastructureBlocked(e.target.checked)
                setUncertainRetry(false)
              }}
            />
            <span>Blocked infrastructure</span>
          </label>
        </fieldset>

        <div className="field">
          <div className="flex items-baseline justify-between gap-2">
            <label htmlFor="report-description">Fictional description (optional)</label>
            <span className="meta-line tabular-nums">{description.length} / 200</span>
          </div>
          <textarea
            id="report-description"
            rows={3}
            value={description}
            onChange={(e) => {
              setDescription(e.target.value)
              setFieldErrors((prev) => {
                const next = { ...prev }
                delete next.description
                return next
              })
              setUncertainRetry(false)
            }}
            placeholder="Optional fictional scenario note (up to 200 characters)"
            aria-invalid={Boolean(fieldErrors.description)}
            aria-describedby={fieldErrors.description ? 'report-desc-err' : undefined}
          />
          {fieldErrors.description && (
            <p id="report-desc-err" className="field-error">
              {fieldErrors.description}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3">
          <button type="button" onClick={onClose} disabled={submitting}>
            Cancel
          </button>
          <button type="submit" className="pill primary" disabled={submitting}>
            {submitting ? 'Submitting report…' : 'Submit report'}
          </button>
        </div>
      </form>
    </ModalDialog>
  )
}
