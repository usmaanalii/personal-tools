import './variations.css'
import { escapeHtml as html } from './dashboard.js'
import { icon } from './icons.js'
import { nameForRange, parseMovement } from './movements.ts'
import { photoSource, resizePhoto } from './photo.js'

function normalize(value) {
  return value.normalize('NFKC').trim().replace(/\s+/g, ' ').toLowerCase()
}

export function profileMarkup(profile) {
  const photo = photoSource(profile?.photo)
  const description =
    typeof profile?.description === 'string' ? profile.description.trim() : ''
  if (!photo && !description) return ''
  return `<section class="variation-profile" aria-label="Variation details">
    ${photo ? `<img src="${photo}" alt="${html(profile.name ? `Photo of ${profile.name}` : 'Exercise variation photo')}" loading="lazy" decoding="async">` : ''}
    ${description ? `<p>${html(description)}</p>` : ''}
  </section>`
}

export function editVariation({
  variant = null,
  movement = '',
  families = [],
  profiles = {},
  onSave,
  notify,
}) {
  const opener = document.activeElement
  const existing =
    variant && Object.hasOwn(profiles, variant.name)
      ? profiles[variant.name]
      : null
  const currentFamily = variant?.familyName || existing?.familyName || movement
  const familyNames = families
    .map((family) => family.name)
    .sort((first, second) => first.localeCompare(second))
  const familyChoices = familyNames
    .map((name) => `<option value="${html(name)}"></option>`)
    .join('')
  const title = variant
    ? 'Edit details'
    : movement
      ? 'Add rep range'
      : 'New movement'
  const dialog = document.createElement('dialog')
  dialog.className = 'variation-dialog'
  dialog.setAttribute('aria-labelledby', 'variation-dialog-title')
  dialog.innerHTML = `<form class="variation-form">
    <h2 id="variation-dialog-title">${title}</h2>
    <label class="variation-field" for="variation-family">
      <span>Movement</span>
      <input id="variation-family" name="family" list="variation-movements" type="text" value="${html(currentFamily)}" placeholder="e.g. Incline Dumbbell Bench Press" maxlength="150" required autocomplete="off"${movement ? ' readonly' : ' autofocus'}>
      <datalist id="variation-movements">${familyChoices}</datalist>
    </label>
    <label class="variation-field" for="variation-range">
      <span>Rep range${variant || movement ? '' : ' <small>Optional</small>'}</span>
      <input id="variation-range" name="range" type="text" value="${html(variant?.repTarget ?? '')}" autocomplete="off" maxlength="18" placeholder="${variant ? 'No target' : 'e.g. 8–12'}" ${variant ? 'readonly' : movement ? 'autofocus' : ''} aria-describedby="variation-error">
    </label>
    ${variant ? `<p class="variation-status">Original label · ${html(variant.name)}</p>` : ''}
    <label class="variation-field" for="variation-description">
      <span>Description <small>Optional</small></span>
      <textarea id="variation-description" name="description" rows="3" placeholder="Setup, grip or technique notes">\n${html(existing?.description ?? '')}</textarea>
    </label>
    <fieldset class="variation-photo">
      <legend>Exercise photo <small>Optional</small></legend>
      <div data-variation-preview></div>
      <div class="variation-photo-actions">
        <label class="button secondary variation-file-button">
          ${icon('upload', 16)} Choose photo
          <input type="file" accept="image/*" aria-label="Choose photo" data-variation-photo>
        </label>
        <label class="button secondary variation-file-button">
          Take photo
          <input type="file" accept="image/*" capture="environment" aria-label="Take photo" data-variation-photo>
        </label>
        <button class="button ghost" type="button" data-variation-remove>Remove photo</button>
      </div>
      <p class="variation-status" data-photo-status role="status"></p>
    </fieldset>
    <p id="variation-error" class="variation-error" role="alert"></p>
    <div class="variation-form-actions">
      <button class="button secondary" type="button" data-variation-cancel>Cancel</button>
      <button class="button primary" type="submit" data-variation-save>Save</button>
    </div>
  </form>`

  const form = dialog.querySelector('form')
  const family = form.elements.namedItem('family')
  const range = form.elements.namedItem('range')
  const description = form.elements.namedItem('description')
  const preview = form.querySelector('[data-variation-preview]')
  const photoInputs = form.querySelectorAll('[data-variation-photo]')
  const photoStatus = form.querySelector('[data-photo-status]')
  const remove = form.querySelector('[data-variation-remove]')
  const cancel = form.querySelector('[data-variation-cancel]')
  const submit = form.querySelector('[data-variation-save]')
  const error = form.querySelector('#variation-error')
  let photo = photoSource(existing?.photo)
  let photoRequest = 0
  let photoPending = false
  let saving = false

  function syncPhoto() {
    preview.innerHTML = photo
      ? `<img src="${photo}" alt="Exercise photo preview" decoding="async">`
      : ''
    remove.hidden = !photo && !photoPending
    submit.disabled = photoPending || saving
  }

  function clearError() {
    error.textContent = ''
    family.removeAttribute('aria-invalid')
    range.removeAttribute('aria-invalid')
  }

  function formError(message, field) {
    error.textContent = message
    if (field) {
      field.setAttribute('aria-invalid', 'true')
      field.focus()
    }
  }

  for (const input of photoInputs) {
    input.addEventListener('change', async () => {
      const file = input.files?.[0]
      if (!file) return
      input.value = ''
      const request = ++photoRequest
      photoPending = true
      photoStatus.textContent = 'Preparing photo…'
      syncPhoto()
      try {
        const resized = await resizePhoto(file)
        if (request !== photoRequest) return
        photo = resized
        photoStatus.textContent = 'Photo ready.'
      } catch {
        if (request !== photoRequest) return
        photoStatus.textContent =
          'This photo could not be opened. Try a JPEG, PNG or WebP image.'
      } finally {
        if (request === photoRequest) {
          photoPending = false
          syncPhoto()
        }
      }
    })
  }

  remove.addEventListener('click', () => {
    photoRequest++
    photoPending = false
    photo = ''
    photoStatus.textContent = 'Photo removed.'
    syncPhoto()
    photoInputs[0].focus()
  })

  family.addEventListener('input', clearError)
  range.addEventListener('input', clearError)
  cancel.addEventListener('click', () => dialog.close())
  dialog.addEventListener('cancel', (event) => {
    if (saving) event.preventDefault()
  })
  dialog.addEventListener(
    'close',
    () => {
      photoRequest++
      dialog.remove()
      if (opener?.isConnected) opener.focus({ preventScroll: true })
    },
    { once: true },
  )

  form.addEventListener('submit', async (event) => {
    event.preventDefault()
    if (saving || photoPending) return
    clearError()
    const typedFamily = family.value.trim()
    if (!typedFamily) {
      formError('Enter a movement name.', family)
      return
    }
    const parsed = parseMovement(typedFamily)
    if (parsed.repTarget) {
      formError('Enter the rep range in the separate field.', family)
      return
    }
    const selected = families.find((item) =>
      [typedFamily, parsed.familyName].some(
        (name) => normalize(item.name) === normalize(name),
      ),
    )
    const familyName = selected?.name ?? parsed.familyName
    const exactName = variant?.name ?? nameForRange(familyName, range.value)
    const target = parseMovement(exactName).repTarget
    if (
      !variant &&
      range.value.trim() &&
      (!target ||
        nameForRange(familyName, target) !== exactName ||
        (target.includes('-') &&
          Number(target.split('-')[0]) > Number(target.split('-')[1])))
    ) {
      formError('Enter a rep target such as 8, 8–12 or 12+.', range)
      return
    }
    const duplicate =
      !variant &&
      (selected?.variants.some((item) => item.repTarget === target) ||
        families.some((item) =>
          item.variants.some(
            (entry) => normalize(entry.name) === normalize(exactName),
          ),
        ))
    if (duplicate) {
      formError(
        target
          ? 'This rep range is already saved. Choose a different range.'
          : 'This movement is already saved. Add a rep range.',
        range,
      )
      return
    }

    const profile = {
      name: exactName,
      familyName,
      description: description.value.trim(),
      photo,
    }
    const controls = [...form.elements].filter((control) => !control.disabled)
    saving = true
    for (const control of controls) control.disabled = true
    submit.textContent = 'Saving…'
    try {
      await onSave(profile)
      dialog.close()
      notify?.(
        variant
          ? 'Details updated.'
          : target
            ? 'Rep range saved.'
            : 'Movement saved.',
      )
    } catch {
      saving = false
      for (const control of controls) control.disabled = false
      submit.textContent = 'Save'
      formError('Details could not be saved. Try again.')
    }
  })

  syncPhoto()
  document.body.append(dialog)
  dialog.showModal()
}
