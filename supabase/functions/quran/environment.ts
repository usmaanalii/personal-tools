type EnvironmentVariables = Readonly<Record<string, string | undefined>>

export function resolveQuranCredentials(variables: EnvironmentVariables) {
  const environment = variables.QF_ENV ?? 'prelive'
  const prefix = environment === 'production' ? 'QF_PRODUCTION' : 'QF_PRELIVE'
  const clientId = variables[`${prefix}_CLIENT_ID`]
  const clientSecret = variables[`${prefix}_CLIENT_SECRET`]

  if (environment === 'prelive' && !clientId && !clientSecret) {
    return {
      environment,
      clientId: variables.QF_CLIENT_ID ?? '',
      clientSecret: variables.QF_CLIENT_SECRET ?? '',
    }
  }

  return {
    environment,
    clientId: clientId ?? '',
    clientSecret: clientSecret ?? '',
  }
}

export function resolveQuranOrigins(allowedOrigins: string | undefined) {
  return (allowedOrigins ?? 'https://usmaanalii.github.io')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
}
