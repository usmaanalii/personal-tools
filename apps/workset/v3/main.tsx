import { createRoot } from 'react-dom/client'
import { Training } from './training.tsx'
import './style.css'
import { openSample } from './storage.ts'

const app = document.getElementById('app')

if (!app) throw new Error('Missing Workset root')

const root = createRoot(app)

openSample()
  .then(async (store) => {
    root.render(<Training {...store} />)

    if (!('serviceWorker' in navigator) || location.pathname !== '/workset/')
      return

    const offline = await navigator.serviceWorker
      .register('./offline.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => 'Ready offline')
      .catch(() => 'Offline reopening unavailable. Keep this tab open.')

    root.render(<Training {...store} offline={offline} />)
  })
  .catch(() => {
    root.render(
      <p role="alert">
        Couldn’t open the local sample. Check browser storage and reload.
      </p>,
    )
  })
