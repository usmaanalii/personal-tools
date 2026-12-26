export function canRestoreFormFocus(form: HTMLFormElement) {
  const active = document.activeElement

  return active === document.body || form.contains(active)
}
