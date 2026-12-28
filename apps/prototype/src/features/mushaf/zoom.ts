type Contacts = ArrayLike<Pick<Touch, 'clientX' | 'clientY'>>

export const minimumZoom = 75
export const maximumZoom = 200

function getDistance(contacts: Contacts) {
  const first = contacts[0]
  const second = contacts[1]

  if (!first || !second) return 0

  return Math.hypot(
    second.clientX - first.clientX,
    second.clientY - first.clientY,
  )
}

export function getZoom(percent: number) {
  return Math.max(minimumZoom, Math.min(maximumZoom, Math.round(percent)))
}

export function getPinchZoom(
  percent: number,
  start: Contacts,
  current: Contacts,
) {
  const initial = getDistance(start)
  const distance = getDistance(current)

  if (!initial || !distance) return percent

  return getZoom((percent * distance) / initial)
}
