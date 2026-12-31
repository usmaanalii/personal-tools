import type { BookPage } from './enrolment'
import { IconButton } from '@scratch-pages/ui'
import { formatBookDate } from './book-date'
import { createContext, useContext, useEffect, useState } from 'react'
import { areaSchema, revisionDay, type Area } from './revision-day'
import { outlineButton, backButton } from './recitation-styles'

const key = 'hifz-sunrise-area'
function savedArea() {
  try {
    return areaSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? 'null'))
      .data
  } catch {
    return undefined
  }
}

export function useRevisionClock(pages?: readonly BookPage[]) {
  const [area, setArea] = useState(savedArea)
  const [now, setNow] = useState(() => new Date())
  const day = revisionDay(now, area, pages)
  const at =
    day.beforeSunrise && day.today === day.local ? day.start : day.deadline.at
  useEffect(() => {
    const refresh = () => setNow(new Date())
    const midnight = new Date(now)
    midnight.setHours(24, 0, 0, 0)
    const timer = window.setTimeout(
      refresh,
      Math.min(at, midnight.getTime()) - Date.now(),
    )
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [now, at])
  return { ...day, area, setArea }
}

export const RevisionClock = createContext<ReturnType<
  typeof useRevisionClock
> | null>(null)

export function useRevisionDay() {
  const clock = useContext(RevisionClock)
  if (!clock) throw new Error('Missing revision clock')
  return clock
}

export function RevisionDeadline() {
  const { today, deadline, area, setArea } = useRevisionDay()
  const [open, setOpen] = useState(false)
  const [pending, setPending] = useState(false)
  const [message, setMessage] = useState('')
  function update(next?: Area) {
    setArea(next)
    setMessage('')
    setPending(false)
    try {
      if (next) localStorage.setItem(key, JSON.stringify(next))
      else localStorage.removeItem(key)
    } catch {
      setMessage('Couldn’t save this change on this device.')
    }
  }
  function locate() {
    function failed() {
      setPending(false)
      setMessage('Location unavailable. Your deadline hasn’t changed.')
    }
    if (!navigator.geolocation) return failed()
    setPending(true)
    setMessage('')
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        update({
          latitude: Math.round(coords.latitude * 10) / 10,
          longitude: Math.round(coords.longitude * 10) / 10,
          zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        })
      },
      failed,
      { timeout: 15000 },
    )
  }
  const when = new Date(deadline.at)
    .toLocaleString('en-GB', {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
    .replace(',', '')
  return (
    <div className="text-sm text-book-muted">
      <div className="flex items-center">
        <time
          className="me-auto"
          dateTime={today}
          title={formatBookDate(today, 'full')}
        >
          {formatBookDate(today, 'compact')}
        </time>

        <IconButton
          icon="sunrise"
          label={`Sunrise settings, due by ${when}`}
          className="text-book-mark! hover:enabled:bg-book-wash! aria-expanded:bg-book-wash"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        />
      </div>

      {open && (
        <div className="pb-3">
          <strong className="text-book-ink">Due by {when}</strong>

          <p className="mt-0">
            After midnight, finishing the previous day’s readings brings today’s
            pages forward. Unfinished readings become overdue at this deadline.{' '}
            {deadline.solar
              ? 'Sunrise is estimated for your saved area.'
              : 'The deadline is 6:00 am when local sunrise is unavailable.'}
          </p>

          <p>
            Only your approximate location is saved on this device. Update it
            when you travel.
          </p>

          <button
            type="button"
            className={outlineButton}
            disabled={pending}
            onClick={locate}
          >
            {pending
              ? 'Finding location…'
              : area
                ? 'Update location'
                : 'Use location for sunrise'}
          </button>

          {area && (
            <button
              type="button"
              className={`${backButton} ms-2`}
              disabled={pending}
              onClick={() => update()}
            >
              Forget location
            </button>
          )}

          {message && <p role="status">{message}</p>}
        </div>
      )}
    </div>
  )
}
