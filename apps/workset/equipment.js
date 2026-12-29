import './equipment.css'
import { escapeHtml as html } from './dashboard.js'
import { icon } from './icons.js'
import { photoSource, resizePhoto } from './photo.js'

const machineTypes = [
  'Adjustable bench',
  'Cable station',
  'Chest press',
  'Hack squat',
  'Lat pulldown',
  'Leg extension',
  'Leg press',
  'Seated row',
  'Smith machine',
]

const normalized = (text) => (text ?? '').trim().toLocaleLowerCase()

function recordId(type) {
  const id =
    globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)
  return `${type}:${id}`
}

function gymLabel(gym) {
  return gym?.name || 'Gym'
}

function machineNotes(machine) {
  return [machine.type, machine.cableTension].filter(Boolean)
}

function matchingMachines(selected, machines, variantById) {
  const sharedIds = new Set(selected.variationIds ?? [])
  const familyIds = new Set(
    [...sharedIds].map((id) => variantById.get(id)?.familyId).filter(Boolean),
  )
  const machineType = normalized(selected.type)

  return machines
    .flatMap((machine) => {
      if (machine.id === selected.id) return []
      const variations = machine.variationIds ?? []
      if (
        variations.some(
          (id) =>
            sharedIds.has(id) || familyIds.has(variantById.get(id)?.familyId),
        )
      ) {
        return [{ machine, reason: 'Same movement', priority: 0 }]
      }
      if (machineType && normalized(machine.type) === machineType) {
        return [{ machine, reason: 'Same machine type', priority: 1 }]
      }
      return []
    })
    .sort(
      (a, b) =>
        a.priority - b.priority || a.machine.name.localeCompare(b.machine.name),
    )
}

function machineThumbnail(machine) {
  const photo = photoSource(machine.photo)
  return photo
    ? `<img class="equipment-thumb" src="${photo}" alt="" loading="lazy">`
    : `<span class="equipment-thumb equipment-placeholder">${icon('workout', 19)}</span>`
}

function machineRow(machine, gym, active = false, meta = '') {
  return `<li><button class="equipment-machine-row" type="button" data-machine="${html(machine.id)}"${active ? ' aria-current="true"' : ''}>
    ${machineThumbnail(machine)}
    <span class="equipment-machine-row-text"><strong>${html(machine.name)}</strong><span>${html([gymLabel(gym), meta || machine.type].filter(Boolean).join(' · '))}</span></span>
    <span class="equipment-machine-arrow">${icon('arrow', 17)}</span>
  </button></li>`
}

function machineDetail(machine, gym, alternates, gymById, variantById) {
  const photo = photoSource(machine.photo)
  const variationNames = [
    ...new Set(
      (machine.variationIds ?? []).map(
        (id) => variantById.get(id)?.familyName ?? id,
      ),
    ),
  ]
  return `<article class="panel equipment-detail" aria-labelledby="equipment-machine-name">
    <header class="equipment-detail-heading">
      <div>
        <h2 id="equipment-machine-name" tabindex="-1">${html(machine.name)}</h2>
        <p>${html([gymLabel(gym), gym?.location, machine.type].filter(Boolean).join(' · '))}</p>
      </div>
      <button class="button secondary" type="button" data-edit-machine>Edit machine</button>
    </header>
    ${photo ? `<img class="equipment-hero" src="${photo}" alt="${html(`Photo of ${machine.name} at ${gymLabel(gym)}`)}">` : ''}
    ${
      machine.description || machine.cableTension
        ? `<dl class="equipment-facts">
      ${machine.description ? `<div><dt>Setup and description</dt><dd>${html(machine.description)}</dd></div>` : ''}
      ${machine.cableTension ? `<div><dt>Cable tension or pulley ratio</dt><dd>${html(machine.cableTension)}</dd></div>` : ''}
    </dl>`
        : ''
    }
    <section class="equipment-detail-section">
      <h3>Assigned movements</h3>
      ${
        variationNames.length
          ? `<ul class="equipment-chip-list">${variationNames.map((name) => `<li class="equipment-chip">${html(name)}</li>`).join('')}</ul>`
          : '<p>Assign movements to make this machine easier to find while logging.</p>'
      }
    </section>
    <section class="equipment-detail-section">
      <h3>Suggested alternates</h3>
      ${
        alternates.length
          ? `<ul class="equipment-machine-list">${alternates.map(({ machine: alternative, reason }) => machineRow(alternative, gymById.get(alternative.gymId), false, [reason, ...machineNotes(alternative)].join(' · '))).join('')}</ul>`
          : '<p>Machines with a matching type or movement will appear here.</p>'
      }
    </section>
  </article>`
}

function gymForm() {
  return `<label class="equipment-field" for="equipment-gym-name"><span>Gym name</span>
    <input id="equipment-gym-name" name="name" required autofocus>
  </label>
  <label class="equipment-field" for="equipment-gym-location"><span>Location <small>Optional</small></span>
    <input id="equipment-gym-location" name="location" placeholder="Branch or neighbourhood">
  </label>`
}

function machineForm(machine, gyms, activeGym, types) {
  return `<div class="equipment-form-grid">
    <label class="equipment-field" for="equipment-machine-gym"><span>Gym</span>
      <select id="equipment-machine-gym" name="gymId" required>
        ${gyms.map((gym) => `<option value="${html(gym.id)}"${gym.id === (machine?.gymId || activeGym) ? ' selected' : ''}>${html(gym.name)}${gym.location ? ` · ${html(gym.location)}` : ''}</option>`).join('')}
      </select>
    </label>
    <label class="equipment-field" for="equipment-machine-title"><span>Machine name</span>
      <input id="equipment-machine-title" name="name" value="${html(machine?.name)}" required autofocus>
    </label>
    <label class="equipment-field" for="equipment-machine-type"><span>Machine type <small>Optional</small></span>
      <input id="equipment-machine-type" name="type" list="equipment-types" value="${html(machine?.type)}" placeholder="e.g. Cable station">
      <datalist id="equipment-types">${types.map((type) => `<option value="${html(type)}"></option>`).join('')}</datalist>
    </label>
    <label class="equipment-field" for="equipment-machine-tension"><span>Cable tension or pulley ratio <small>Optional</small></span>
      <input id="equipment-machine-tension" name="cableTension" value="${html(machine?.cableTension)}" placeholder="e.g. 2:1 pulley">
    </label>
  </div>
  <label class="equipment-field" for="equipment-machine-description"><span>Setup and description <small>Optional</small></span>
    <textarea id="equipment-machine-description" name="description" rows="3" placeholder="Seat or pin settings, attachments, and where to find it">${html(machine?.description)}</textarea>
  </label>
  <fieldset class="equipment-field">
    <legend>Movements <small>Optional</small></legend>
    <div data-equipment-assignments></div>
    <label class="sr-only" for="equipment-variant-search">Find a movement</label>
    <input id="equipment-variant-search" type="search" placeholder="Find a movement" autocomplete="off" aria-controls="equipment-variant-results">
    <ul id="equipment-variant-results" data-equipment-variant-results></ul>
    <p data-equipment-variant-status class="equipment-field-status" role="status"></p>
  </fieldset>
  <fieldset class="equipment-field">
    <legend>Machine photo <small>Optional</small></legend>
    <div data-equipment-photo></div>
    <div class="equipment-photo-actions">
      <label class="button secondary equipment-file-button">
        ${icon('upload', 16)} Choose photo
        <input type="file" accept="image/*" data-photo-input>
      </label>
      <label class="button secondary equipment-file-button">
        Take photo
        <input type="file" accept="image/*" capture="environment" data-photo-input>
      </label>
      <button type="button" class="button secondary" data-remove-photo hidden>Remove photo</button>
    </div>
    <p class="equipment-field-status" data-equipment-photo-status role="status"></p>
  </fieldset>`
}

export function renderEquipment(
  root,
  {
    gyms: initialGyms = [],
    machines: initialMachines = [],
    variants = [],
    saveEquipment,
    navigate,
    notify,
  } = {},
) {
  let gyms = initialGyms
  let machines = initialMachines
  let gymFilter = ''
  let selectedId = machines[0]?.id
  const variantById = new Map(variants.map((variant) => [variant.id, variant]))

  function draw() {
    const visible = machines.filter(
      (machine) => !gymFilter || machine.gymId === gymFilter,
    )
    const selected =
      visible.find((machine) => machine.id === selectedId) ?? visible[0]
    const gymById = new Map(gyms.map((gym) => [gym.id, gym]))
    selectedId = selected?.id
    root.innerHTML = `<header class="view-head equipment-page-head">
      <div><h1>Gym equipment</h1><p>Save the machines and setups you use at each gym.</p></div>
      <button class="button secondary" type="button" data-equipment-back>Back to log</button>
    </header>
    <div class="equipment-columns">
      <section class="panel equipment-directory" aria-labelledby="equipment-directory-title">
        <header><h2 id="equipment-directory-title">Machines</h2></header>
        <div class="equipment-directory-actions">
          <button class="button ${gyms.length ? 'secondary' : 'primary'}" type="button" data-add-gym>${icon('plus', 17)} Add gym</button>
          ${gyms.length ? `<button class="button primary" type="button" data-add-machine>${icon('plus', 17)} Add machine</button>` : ''}
        </div>
        ${
          gyms.length
            ? `<label class="equipment-field" for="equipment-gym-filter"><span>Gym</span><select id="equipment-gym-filter">
          <option value="">All gyms</option>
          ${gyms.map((gym) => `<option value="${html(gym.id)}"${gym.id === gymFilter ? ' selected' : ''}>${html(gym.name)}${gym.location ? ` · ${html(gym.location)}` : ''}</option>`).join('')}
        </select></label>`
            : ''
        }
        ${
          visible.length
            ? `<ul class="equipment-machine-list">${visible.map((machine) => machineRow(machine, gymById.get(machine.gymId), machine.id === selectedId)).join('')}</ul>`
            : `<p class="equipment-empty">${gyms.length ? 'Add a machine to keep its setup and photo handy.' : 'Add a gym to start saving its equipment.'}</p>`
        }
      </section>
      ${selected ? machineDetail(selected, gymById.get(selected.gymId), matchingMachines(selected, machines, variantById), gymById, variantById) : ''}
    </div>
    <dialog class="equipment-dialog" aria-labelledby="equipment-dialog-title"></dialog>`
    root
      .querySelector('[data-equipment-back]')
      .addEventListener('click', () => navigate?.('log'))
    root
      .querySelector('[data-add-gym]')
      .addEventListener('click', (event) =>
        openEditor('gym', event.currentTarget),
      )
    root
      .querySelector('[data-add-machine]')
      ?.addEventListener('click', (event) =>
        openEditor('machine', event.currentTarget),
      )
    root
      .querySelector('[data-edit-machine]')
      ?.addEventListener('click', (event) =>
        openEditor('machine', event.currentTarget, selected),
      )
    root
      .querySelector('#equipment-gym-filter')
      ?.addEventListener('change', (event) => {
        gymFilter = event.currentTarget.value
        draw()
        root.querySelector('#equipment-gym-filter')?.focus()
      })
    for (const button of root.querySelectorAll('[data-machine]')) {
      button.addEventListener('click', () => {
        selectedId = button.dataset.machine
        const target = machines.find((machine) => machine.id === selectedId)
        if (gymFilter && target?.gymId !== gymFilter)
          gymFilter = target?.gymId ?? ''
        draw()
        focusDetail()
      })
    }
  }

  function focusDetail() {
    const heading = root.querySelector('#equipment-machine-name')
    heading?.focus({ preventScroll: true })
    heading?.scrollIntoView({ block: 'nearest' })
  }

  function openEditor(type, opener, machine) {
    const dialog = root.querySelector('.equipment-dialog')
    const isGym = type === 'gym'
    const title = isGym ? 'Add gym' : machine ? 'Edit machine' : 'Add machine'
    const types = [
      ...new Set([
        ...machineTypes,
        ...machines.map((item) => item.type).filter(Boolean),
      ]),
    ].sort()
    const initialGym =
      gymFilter ||
      machines.find((item) => item.id === selectedId)?.gymId ||
      gyms[0]?.id
    dialog.innerHTML = `<form class="equipment-form">
      <header><h2 id="equipment-dialog-title">${title}</h2></header>
      ${isGym ? gymForm() : machineForm(machine, gyms, initialGym, types)}
      <p class="equipment-form-error" role="alert" data-save-error></p>
      <div class="equipment-form-actions">
        <button class="button secondary" type="button" data-close-editor>Cancel</button>
        <button class="button primary" type="submit">${isGym ? 'Save gym' : 'Save machine'}</button>
      </div>
    </form>`

    const form = dialog.querySelector('form')
    const submit = form.querySelector('[type="submit"]')
    const cancel = form.querySelector('[data-close-editor]')
    const error = form.querySelector('[data-save-error]')
    const assignments = new Set(machine?.variationIds ?? [])
    let photo = photoSource(machine?.photo)
    let photoRequest = 0
    let photoLoading = false
    let saving = false

    function refreshPhoto() {
      const preview = form.querySelector('[data-equipment-photo]')
      preview.innerHTML = photo
        ? `<img class="equipment-photo-preview" src="${photo}" alt="Machine photo preview">`
        : ''
      form.querySelector('[data-remove-photo]').hidden = !photo
      submit.disabled = saving || photoLoading
    }

    if (!isGym) {
      const search = form.querySelector('#equipment-variant-search')
      const results = form.querySelector('[data-equipment-variant-results]')
      const chips = form.querySelector('[data-equipment-assignments]')
      const variationStatus = form.querySelector(
        '[data-equipment-variant-status]',
      )
      const photoStatus = form.querySelector('[data-equipment-photo-status]')
      const movement = (id) => variantById.get(id)?.familyName ?? id
      function refreshVariations() {
        // Existing machine links keep their exact IDs, even when several
        // original labels map to the same movement.
        const assigned = new Set([...assignments].map(movement))
        chips.innerHTML = assigned.size
          ? `<ul class="equipment-chip-list">${[...assigned].map((name) => `<li><button class="equipment-chip equipment-chip-remove" type="button" data-remove-variation="${html(name)}" aria-label="Remove ${html(name)}">${html(name)} <span aria-hidden="true">×</span></button></li>`).join('')}</ul>`
          : ''
        const query = normalized(search.value)
        const matched = []
        if (query) {
          const seen = new Set(assigned)
          for (const variant of variants) {
            if (seen.has(variant.familyName)) continue
            if (
              !normalized(`${variant.name} ${variant.familyName}`).includes(
                query,
              )
            )
              continue
            seen.add(variant.familyName)
            matched.push(variant)
            if (matched.length === 8) break
          }
        }
        results.innerHTML = matched
          .map(
            (variant) =>
              `<li><button class="equipment-match" type="button" data-add-variation="${html(variant.id)}">${html(variant.familyName)}</button></li>`,
          )
          .join('')
        variationStatus.textContent =
          query && !matched.length ? 'No unassigned movements found.' : ''
      }
      refreshVariations()
      search.addEventListener('input', refreshVariations)
      search.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') event.preventDefault()
        if (event.key === 'ArrowDown' && results.firstElementChild) {
          event.preventDefault()
          results.querySelector('button').focus()
        }
      })
      results.addEventListener('click', (event) => {
        const button = event.target.closest('[data-add-variation]')
        if (!button) return
        assignments.add(button.dataset.addVariation)
        search.value = ''
        refreshVariations()
        variationStatus.textContent = 'Movement assigned.'
        search.focus()
      })
      chips.addEventListener('click', (event) => {
        const button = event.target.closest('[data-remove-variation]')
        if (!button) return
        for (const id of assignments)
          if (movement(id) === button.dataset.removeVariation)
            assignments.delete(id)
        refreshVariations()
        variationStatus.textContent = 'Movement removed.'
        search.focus()
      })
      refreshPhoto()
      for (const input of form.querySelectorAll('[data-photo-input]')) {
        input.addEventListener('change', async () => {
          if (!input.files[0]) return
          const request = ++photoRequest
          photoLoading = true
          photoStatus.textContent = 'Preparing photo…'
          refreshPhoto()
          try {
            const resized = await resizePhoto(input.files[0])
            if (request !== photoRequest) return
            photo = resized
            photoStatus.textContent = 'Photo ready.'
          } catch {
            if (request !== photoRequest) return
            photoStatus.textContent =
              'This photo could not be opened. Try a JPEG, PNG or WebP image.'
          } finally {
            input.value = ''
            if (request === photoRequest) {
              photoLoading = false
              refreshPhoto()
            }
          }
        })
      }
      form
        .querySelector('[data-remove-photo]')
        .addEventListener('click', () => {
          photoRequest++
          photoLoading = false
          photo = ''
          photoStatus.textContent = 'Photo removed.'
          refreshPhoto()
          form.querySelector('[data-photo-input]').focus()
        })
    }

    dialog.addEventListener(
      'close',
      () => {
        photoRequest++
        if (opener.isConnected) opener.focus()
      },
      { once: true },
    )
    dialog.addEventListener('cancel', (event) => {
      if (saving) event.preventDefault()
    })
    cancel.addEventListener('click', () => dialog.close())
    form.addEventListener('submit', async (event) => {
      event.preventDefault()
      if (saving || photoLoading) return
      const fields = new FormData(form)
      const value = (name) => String(fields.get(name) ?? '').trim()
      if (!value('name')) {
        error.textContent = isGym
          ? 'Enter a gym name.'
          : 'Enter a machine name.'
        form.elements.namedItem('name').focus()
        return
      }

      saving = true
      submit.disabled = true
      cancel.disabled = true
      error.textContent = ''
      if (isGym) {
        const gym = {
          id: recordId('gym'),
          name: value('name'),
          location: value('location'),
        }
        const next = [...gyms, gym]
        try {
          await saveEquipment({ gyms: next, machines })
          gyms = next
          gymFilter = gym.id
          dialog.close()
          if (root.isConnected) {
            draw()
            root.querySelector('[data-add-machine]').focus()
            notify?.('Gym saved.')
          }
        } catch {
          error.textContent = 'The gym could not be saved. Try again.'
          saving = false
          submit.disabled = false
          cancel.disabled = false
        }
        return
      }

      const updated = {
        ...machine,
        id: machine?.id ?? recordId('machine'),
        gymId: value('gymId'),
        name: value('name'),
        type: value('type'),
        description: value('description'),
        cableTension: value('cableTension'),
        photo,
        variationIds: [...assignments],
      }
      const next = machine
        ? machines.map((item) => (item.id === machine.id ? updated : item))
        : [...machines, updated]
      try {
        await saveEquipment({ gyms, machines: next })
        machines = next
        selectedId = updated.id
        if (gymFilter) gymFilter = updated.gymId
        dialog.close()
        if (root.isConnected) {
          draw()
          focusDetail()
          notify?.('Machine saved.')
        }
      } catch {
        error.textContent = 'The machine could not be saved. Try again.'
        saving = false
        submit.disabled = false
        cancel.disabled = false
      }
    })
    dialog.showModal()
  }

  draw()
}
