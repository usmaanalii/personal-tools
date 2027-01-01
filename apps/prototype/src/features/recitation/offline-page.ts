export async function installOffline() {
  const registration =
    (await navigator.serviceWorker.getRegistration(location.href)) ??
    (await navigator.serviceWorker.register('./offline.js'))
  const worker = registration.installing

  if (!worker || registration.active) return

  await new Promise<void>((resolve, reject) => {
    worker.addEventListener('statechange', () => {
      if (worker.state === 'activated') resolve()
      if (worker.state === 'redundant')
        reject(new Error('Offline installation failed'))
    })
  })
}
