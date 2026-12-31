export const baseURL = process.env['PLAYWRIGHT_BASE_URL']
const target = baseURL ? new URL(baseURL) : undefined
const local =
  target?.protocol === 'http:' &&
  ['localhost', '127.0.0.1'].includes(target.hostname)

if (
  !target ||
  (target.protocol !== 'https:' && !local) ||
  !target.pathname.endsWith('/')
) {
  throw new Error(
    'Set PLAYWRIGHT_BASE_URL to the deployment root URL, including its prefix and trailing slash.',
  )
}
