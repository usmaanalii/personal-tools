import { createRoot } from 'react-dom/client'
import { Training } from './training.tsx'
import './style.css'
import { openSample } from './storage.ts'

const app = document.getElementById('app')

if (!app) throw new Error('Missing Workset root')

const root = createRoot(app)

openSample()
  .then((store) => root.render(<Training {...store} />))
  .catch(() => {
    root.render(
      <p role="alert">
        Couldn’t open the local sample. Check browser storage and reload.
      </p>,
    )
  })
