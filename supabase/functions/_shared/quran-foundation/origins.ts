export function resolveQuranOrigins(allowedOrigins: string | undefined) {
  return (allowedOrigins ?? 'https://usmaanalii.github.io')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}
