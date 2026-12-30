import { BookSelect } from './book-select'
import { useState } from 'react'
import { periods, type Timing, type Reading } from './enrolment'
import { getToday } from './schedule'
import { readingTime, localTime } from './reading-insights'
import {
  backButton,
  field,
  outlineButton,
  primaryButton,
  tabButton,
} from './recitation-styles'

export type Recital = Timing & Pick<Reading, 'completed_date'>
export function RecitationTime({
  value,
  scheduled,
  image,
  onChange,
  editing,
  setEditing,
}: {
  readonly editing: boolean
  readonly setEditing: (editing: boolean) => void
  readonly value: Recital
  readonly scheduled: string
  readonly image: string | null | undefined
  readonly onChange: (value: Recital) => void
}) {
  const [approx, setApprox] = useState(Boolean(value.recited_period))
  const [date, setDate] = useState(value.completed_date)
  const [time, setTime] = useState(
    value.recited_at ? localTime(value.recited_at, value.recited_timezone) : '',
  )
  const [period, setPeriod] = useState(value.recited_period)
  const [zone, setZone] = useState(
    value.recited_timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone,
  )
  const today = getToday()
  const exact = new Date(`${date}T${time}`)
  const valid =
    date >= scheduled &&
    date <= today &&
    (approx
      ? Boolean(period)
      : exact.getTime() <= Date.now() &&
        localTime(exact.toISOString()) === time)
  const display = readingTime({
    ...value,
    scheduled_date: scheduled,
    mistakes: null,
  })
  function clear() {
    onChange({
      completed_date: value.completed_date,
      recited_at: null,
      recited_period: null,
      recited_timezone: null,
      time_source: null,
    })
  }
  return (
    <div className="grid w-full gap-2 border-0 border-t border-solid border-book-rule pt-3">
      <div className="flex items-baseline justify-between gap-1">
        <strong className="font-book-slab">
          {editing ? 'Recitation time' : 'When did you recite?'}
        </strong>

        <small className="text-book-muted">Optional</small>
      </div>

      {editing ? (
        <div className="grid gap-2">
          <div className="flex gap-3">
            {['Exact time', 'Part of day'].map((name, i) => (
              <button
                key={name}
                type="button"
                className={tabButton}
                aria-current={approx === Boolean(i) ? 'page' : undefined}
                onClick={() => setApprox(Boolean(i))}
              >
                {name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <label className={field}>
              Recited on
              <input
                type="date"
                min={scheduled}
                max={today}
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </label>

            {approx ? (
              <BookSelect
                label="Part of day"
                labelClassName={field}
                value={period ?? ''}
                onChange={(e) =>
                  setPeriod(periods.find((p) => p === e.target.value))
                }
              >
                <option value="">Choose</option>

                {periods.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </BookSelect>
            ) : (
              <label className={field}>
                Time
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </label>
            )}
          </div>

          <small>{zone.replaceAll('_', ' ')}</small>

          {!valid && (
            <small role="status">
              Choose a valid past time on or after {scheduled}.
            </small>
          )}

          <div className="flex justify-between">
            <button
              className={backButton}
              type="button"
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>

            <button
              type="button"
              className={primaryButton}
              disabled={!valid}
              onClick={() => {
                onChange({
                  completed_date: date,
                  recited_timezone: zone,
                  recited_at: approx ? null : exact.toISOString(),
                  recited_period: approx ? period : null,
                  time_source: approx ? 'approximate' : 'manual',
                })
                setEditing(false)
              }}
            >
              Use {approx ? period : time}
            </button>
          </div>
        </div>
      ) : (
        <>
          {display && (
            <div className="flex items-center justify-between">
              {value.completed_date} · {display}
              <button type="button" className={backButton} onClick={clear}>
                Clear time
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              className={outlineButton}
              aria-pressed={value.time_source === 'just_now'}
              onClick={() =>
                onChange({
                  completed_date: getToday(),
                  recited_at: new Date().toISOString(),
                  time_source: 'just_now',
                  recited_timezone:
                    Intl.DateTimeFormat().resolvedOptions().timeZone,
                  recited_period: null,
                })
              }
            >
              Just now
            </button>

            <button
              type="button"
              className={outlineButton}
              onClick={() => {
                setEditing(true)
                setDate(value.completed_date)
                setZone(Intl.DateTimeFormat().resolvedOptions().timeZone)
                setTime(value.recited_at ? localTime(value.recited_at) : '')
                setPeriod(value.recited_period)
                setApprox(Boolean(value.recited_period))
              }}
            >
              {display ? 'Change time' : 'Earlier'}
            </button>
          </div>
        </>
      )}

      {image && (
        <small className="text-book-muted">
          Image added ·{' '}
          {new Date(image).toLocaleString('en-GB', {
            dateStyle: 'medium',
            timeStyle: 'short',
          })}
        </small>
      )}
    </div>
  )
}
