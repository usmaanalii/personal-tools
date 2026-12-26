import { render } from '@testing-library/react'
import App from '../app'
import type { ReaderAuth } from '../reader-account'

export function renderAtPath(path: string, auth?: ReaderAuth) {
  window.history.pushState({}, '', path)

  return render(auth ? <App auth={auth} /> : <App />)
}
