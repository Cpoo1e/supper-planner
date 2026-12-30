// Older offline copies cache the home page even when its query string changes.
// This separate entry point can update them without clearing device storage.
async function update() {
  const registration = await navigator.serviceWorker.register('./sw.js', {updateViaCache:'none'})
  if (!registration.installing) await registration.update()
  const worker = registration.installing || registration.waiting || registration.active
  await new Promise((resolve, reject) => {
    function check() {
      if (worker.state === 'activated') resolve()
      if (worker.state === 'redundant') reject()
    }
    worker.addEventListener('statechange', check)
    check()
  })
  location.replace('./')
}

update().catch(() => {
  document.querySelector('[role=status]').textContent =
    'Couldn’t check for updates. Reconnect and try again, or open your saved planner.'
})
