export function githubRepository(repository, token) {
  const origin = 'https://api.github.com'
  const prefix = `/repos/${repository}/`

  return async (path) => {
    const url = new URL(`${prefix}${path}`, origin)
    if (url.origin !== origin || !url.pathname.startsWith(prefix)) {
      throw new Error('Unexpected GitHub repository API path')
    }
    const response = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
      },
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    })
    if (!response.ok) {
      throw new Error(`GitHub API request failed (HTTP ${response.status})`)
    }
    return response.json()
  }
}
