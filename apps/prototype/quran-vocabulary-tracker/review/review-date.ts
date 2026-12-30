const dateFormat = new Intl.DateTimeFormat('en-GB', {
  dateStyle: 'medium',
  timeZone: 'UTC',
})

export function formatReviewDate(date: string) {
  return dateFormat.format(new Date(date))
}
