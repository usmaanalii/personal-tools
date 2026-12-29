import './equipment.css'
import { Button, Icon } from '@scratch-pages/ui'
import { useRef, useState, type FormEvent } from 'react'
import type { ArchiveRecords, Gym, Machine, Variant } from './model.ts'
import { photoSource, resizePhoto } from './photo.ts'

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

type Directory = Pick<ArchiveRecords, 'gyms' | 'machines'>
type EquipmentProps = Directory & {
  variants: Variant[]
  saveEquipment: (directory: Directory) => Promise<void>
  navigate: (page: 'log') => void
  notify: (message: string) => void
}
type Editor = { kind: 'gym' } | { kind: 'machine'; machine?: Machine }
const normalized = (text?: string) => (text ?? '').trim().toLocaleLowerCase()
const movementNames = (ids: string[] | undefined, byId: Map<string, Variant>) =>
  new Set((ids ?? []).map((id) => byId.get(id)?.familyName ?? id))

function matchingMachines(
  selected: Machine,
  machines: Machine[],
  byId: Map<string, Variant>,
) {
  const names = movementNames(selected.variationIds, byId)
  const type = normalized(selected.type)
  return machines
    .flatMap((machine) => {
      if (selected.id === machine.id) return []
      const movements = movementNames(machine.variationIds, byId)
      if ([...movements].some((name) => names.has(name)))
        return [{ machine, reason: 'Same movement', priority: 0 }]
      if (type && type === normalized(machine.type))
        return [{ machine, reason: 'Same machine type', priority: 1 }]
      return []
    })
    .sort(
      (a, b) =>
        a.priority - b.priority || a.machine.name.localeCompare(b.machine.name),
    )
}

function StationRow({
  machine,
  gym,
  current,
  reason,
  select,
}: {
  machine: Machine
  gym: Gym | undefined
  current?: string | undefined
  reason?: string
  select: (m: Machine) => void
}) {
  const photo = photoSource(machine.photo)
  const details = [
    gym?.name,
    reason,
    machine.type,
    reason && machine.cableTension,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <li>
      <button
        type="button"
        className="equipment-machine-row"
        data-machine={machine.id}
        aria-current={machine.id === current ? 'true' : undefined}
        onClick={() => select(machine)}
      >
        {photo ? (
          <img className="equipment-thumb" src={photo} alt="" loading="lazy" />
        ) : (
          <span className="equipment-thumb equipment-placeholder">
            <Icon name="controls" />
          </span>
        )}

        <span className="equipment-machine-row-text">
          <strong>{machine.name}</strong>

          <span>{details}</span>
        </span>

        <span className="equipment-machine-arrow">
          <Icon name="next" />
        </span>
      </button>
    </li>
  )
}

function GymOptions({ gyms }: { gyms: Gym[] }) {
  return gyms.map((gym) => (
    <option key={gym.id} value={gym.id}>
      {gym.name}

      {gym.location && ` · ${gym.location}`}
    </option>
  ))
}

function Assignments({
  ids,
  variants,
  update,
}: {
  ids: string[]
  variants: Variant[]
  update: (ids: string[]) => void
}) {
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState('')
  const search = useRef<HTMLInputElement>(null)
  const results = useRef<HTMLUListElement>(null)
  const byId = new Map(variants.map((v) => [v.id, v]))
  const assigned = movementNames(ids, byId)
  const seen = new Set(assigned)
  const matched: Variant[] = []
  const term = normalized(query)
  if (term) {
    for (const v of variants) {
      if (
        !seen.has(v.familyName) &&
        normalized(`${v.name} ${v.familyName}`).includes(term)
      ) {
        matched.push(v)
        seen.add(v.familyName)
        if (matched.length === 8) break
      }
    }
  }
  function add(variant: Variant) {
    update([...ids, variant.id])
    setQuery('')
    setMessage('Movement assigned.')
    search.current?.focus()
  }
  function unassign(name: string) {
    update(ids.filter((id) => (byId.get(id)?.familyName ?? id) !== name))
    setMessage('Movement removed.')
    search.current?.focus()
  }
  return (
    <fieldset className="equipment-field">
      <legend>
        Movements <small>Optional</small>
      </legend>

      <div data-equipment-assignments="">
        {assigned.size > 0 && (
          <ul className="equipment-chip-list">
            {[...assigned].map((name) => (
              <li key={name}>
                <button
                  type="button"
                  data-remove-variation={name}
                  className="equipment-chip equipment-chip-remove"
                  aria-label={`Remove ${name}`}
                  onClick={() => unassign(name)}
                >
                  {name}

                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <label className="sr-only" htmlFor="equipment-variant-search">
        Find a movement
      </label>

      <input
        id="equipment-variant-search"
        ref={search}
        type="search"
        placeholder="Find a movement"
        autoComplete="off"
        aria-controls="equipment-variant-results"
        value={query}
        onChange={(event) => {
          setQuery(event.currentTarget.value)
          setMessage('')
        }}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.preventDefault()
          if (event.key === 'ArrowDown' && matched.length > 0) {
            event.preventDefault()
            results.current?.querySelector('button')?.focus()
          }
        }}
      />

      <ul
        ref={results}
        id="equipment-variant-results"
        data-equipment-variant-results=""
      >
        {matched.map((variant) => (
          <li key={variant.id}>
            <button
              type="button"
              className="equipment-match"
              data-add-variation={variant.id}
              onClick={() => add(variant)}
            >
              {variant.familyName}
            </button>
          </li>
        ))}
      </ul>

      <p
        data-equipment-variant-status=""
        className="equipment-field-status"
        role="status"
      >
        {term && !matched.length ? 'No unassigned movements found.' : message}
      </p>
    </fieldset>
  )
}

function showDialog(dialog: HTMLDialogElement | null) {
  if (!dialog) return
  dialog.showModal()
  dialog.querySelector<HTMLInputElement>('input[name="name"]')?.focus()
  return () => dialog.close()
}

type EditorProps = EquipmentProps & {
  editor: Editor
  activeGym: string | undefined
  cancel: () => void
  addedGym: (gym: Gym) => void
  savedMachine: (machine: Machine) => void
}

function EditorDialog({
  gyms,
  machines,
  variants,
  editor,
  activeGym,
  saveEquipment,
  addedGym,
  savedMachine,
  cancel,
}: EditorProps) {
  const machine = editor.kind === 'machine' ? editor.machine : undefined
  const title =
    editor.kind === 'gym' ? 'Add gym' : machine ? 'Edit machine' : 'Add machine'
  const [ids, setIds] = useState(machine?.variationIds ?? [])
  const [photo, setPhoto] = useState(photoSource(machine?.photo))
  const [photoStatus, setPhotoStatus] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const photoVersion = useRef(0)
  const types = [
    ...new Set([
      ...machineTypes,
      ...machines.flatMap((m) => (m.type ? [m.type] : [])),
    ]),
  ].sort()
  async function openPhoto(input: HTMLInputElement) {
    const file = input.files?.[0]
    input.value = ''
    if (!file) return
    const version = ++photoVersion.current
    setLoading(true)
    setPhotoStatus('Preparing photo…')
    try {
      const resized = await resizePhoto(file)
      if (version !== photoVersion.current) return
      setPhoto(resized)
      setPhotoStatus('Photo ready.')
    } catch {
      if (version === photoVersion.current)
        setPhotoStatus(
          'This photo could not be opened. Try a JPEG, PNG or WebP image.',
        )
    } finally {
      if (version === photoVersion.current) setLoading(false)
    }
  }
  function removePhoto() {
    photoVersion.current++
    setPhoto('')
    setPhotoStatus('Photo removed.')
    setLoading(false)
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || loading) return
    const fields = new FormData(event.currentTarget)
    const value = (field: string) => String(fields.get(field) ?? '').trim()
    const name = value('name')
    if (!name) {
      event.currentTarget
        .querySelector<HTMLInputElement>('input[name="name"]')
        ?.focus()
      setError(
        editor.kind === 'gym' ? 'Enter a gym name.' : 'Enter a machine name.',
      )
      return
    }
    setSaving(true)
    setError('')
    try {
      if (editor.kind === 'gym') {
        const gym = {
          id: `gym:${crypto.randomUUID()}`,
          name,
          location: value('location'),
        }
        await saveEquipment({ gyms: [...gyms, gym], machines })
        addedGym(gym)
      } else {
        const next: Machine = {
          ...machine,
          id: machine?.id ?? `machine:${crypto.randomUUID()}`,
          gymId: value('gymId'),
          name,
          type: value('type'),
          description: value('description'),
          cableTension: value('cableTension'),
          photo,
          variationIds: ids,
        }
        await saveEquipment({
          gyms,
          machines: machine
            ? machines.map((m) => (m.id === machine.id ? next : m))
            : [...machines, next],
        })
        savedMachine(next)
      }
    } catch {
      setError(`The ${editor.kind} could not be saved. Try again.`)
      setSaving(false)
    }
  }
  return (
    <dialog
      className="equipment-dialog"
      ref={showDialog}
      aria-labelledby="equipment-dialog-title"
      onCancel={(event) => {
        event.preventDefault()
        if (!saving) cancel()
      }}
    >
      <form className="equipment-form" onSubmit={save}>
        <header>
          <h2 id="equipment-dialog-title">{title}</h2>
        </header>

        {editor.kind === 'gym' ? (
          <>
            <label className="equipment-field">
              <span>Gym name</span>

              <input id="equipment-gym-name" name="name" required />
            </label>

            <label className="equipment-field">
              <span>
                Location <small>Optional</small>
              </span>

              <input
                id="equipment-gym-location"
                name="location"
                placeholder="Branch or neighbourhood"
              />
            </label>
          </>
        ) : (
          <>
            <div className="equipment-form-grid">
              <label className="equipment-field">
                <span>Gym</span>

                <select
                  id="equipment-machine-gym"
                  name="gymId"
                  defaultValue={machine?.gymId ?? activeGym}
                  required
                >
                  <GymOptions gyms={gyms} />
                </select>
              </label>

              <label className="equipment-field">
                <span>Machine name</span>

                <input
                  id="equipment-machine-title"
                  name="name"
                  defaultValue={machine?.name}
                  required
                />
              </label>

              <label className="equipment-field">
                <span>
                  Machine type <small>Optional</small>
                </span>

                <input
                  id="equipment-machine-type"
                  name="type"
                  list="equipment-types"
                  defaultValue={machine?.type}
                  placeholder="e.g. Cable station"
                />

                <datalist id="equipment-types">
                  {types.map((type) => (
                    <option key={type} value={type} />
                  ))}
                </datalist>
              </label>

              <label className="equipment-field">
                <span>
                  Cable tension or pulley ratio <small>Optional</small>
                </span>

                <input
                  id="equipment-machine-tension"
                  name="cableTension"
                  defaultValue={machine?.cableTension}
                  placeholder="e.g. 2:1 pulley"
                />
              </label>
            </div>

            <label className="equipment-field">
              <span>
                Setup and description <small>Optional</small>
              </span>

              <textarea
                id="equipment-machine-description"
                name="description"
                rows={3}
                defaultValue={machine?.description}
                placeholder="Seat or pin settings, attachments, and where to find it"
              />
            </label>

            <Assignments ids={ids} variants={variants} update={setIds} />

            <fieldset className="equipment-field">
              <legend>
                Machine photo <small>Optional</small>
              </legend>

              <div data-equipment-photo="">
                {photo && (
                  <img
                    className="equipment-photo-preview"
                    src={photo}
                    alt="Machine preview"
                  />
                )}
              </div>

              <div className="equipment-photo-actions">
                <label className="button secondary equipment-file-button">
                  Choose photo
                  <input
                    type="file"
                    accept="image/*"
                    data-photo-input=""
                    onChange={(e) => void openPhoto(e.currentTarget)}
                  />
                </label>

                <label className="button secondary equipment-file-button">
                  Take photo
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    data-photo-input=""
                    onChange={(e) => void openPhoto(e.currentTarget)}
                  />
                </label>

                {photo && (
                  <button
                    type="button"
                    className="button secondary"
                    data-remove-photo=""
                    onClick={removePhoto}
                  >
                    Remove photo
                  </button>
                )}
              </div>

              <p
                className="equipment-field-status"
                data-equipment-photo-status=""
                role="status"
              >
                {photoStatus}
              </p>
            </fieldset>
          </>
        )}

        <p className="equipment-form-error" role="alert" data-save-error="">
          {error}
        </p>

        <div className="equipment-form-actions">
          <button
            className="button secondary"
            type="button"
            data-close-editor=""
            disabled={saving}
            onClick={cancel}
          >
            Cancel
          </button>

          <button
            className="button primary"
            type="submit"
            disabled={saving || loading}
          >
            {editor.kind === 'gym' ? 'Save gym' : 'Save machine'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
export function Equipment(props: EquipmentProps) {
  const { gyms, machines, variants, navigate, notify } = props
  const [filter, setFilter] = useState('')
  const [selectedId, selectId] = useState<string>()
  const [editor, edit] = useState<Editor>()
  const heading = useRef<HTMLHeadingElement>(null)
  const addMachine = useRef<HTMLButtonElement>(null)
  const gymById = new Map(gyms.map((g) => [g.id, g]))
  const byId = new Map(variants.map((v) => [v.id, v]))
  const visible = machines.filter((m) => !filter || m.gymId === filter)
  const selected = visible.find((m) => m.id === selectedId) ?? visible[0]
  const gym = selected && gymById.get(selected.gymId)
  const movements = movementNames(selected?.variationIds, byId)
  const alternates = selected ? matchingMachines(selected, machines, byId) : []
  const photo = photoSource(selected?.photo)
  function select(machine: Machine) {
    if (filter) setFilter(machine.gymId)
    selectId(machine.id)
    requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true })
      heading.current?.scrollIntoView({ block: 'nearest' })
    })
  }
  return (
    <>
      <header className="view-head equipment-page-head">
        <div>
          <h1>Gym equipment</h1>

          <p>Save the machines and setups you use at each gym.</p>
        </div>

        <button
          className="button secondary"
          type="button"
          data-equipment-back=""
          onClick={() => navigate('log')}
        >
          Back to log
        </button>
      </header>

      <div className="equipment-columns">
        <section
          className="panel equipment-directory"
          aria-labelledby="equipment-directory-title"
        >
          <header>
            <h2 id="equipment-directory-title">Machines</h2>
          </header>

          <div className="equipment-directory-actions">
            <Button
              className={gyms.length ? 'button secondary' : 'button primary'}
              variant={gyms.length ? 'outline' : 'primary'}
              icon="add"
              data-add-gym=""
              onClick={() => edit({ kind: 'gym' })}
            >
              Add gym
            </Button>

            {gyms.length > 0 && (
              <Button
                ref={addMachine}
                className="button primary"
                icon="add"
                data-add-machine=""
                onClick={() => edit({ kind: 'machine' })}
              >
                Add machine
              </Button>
            )}
          </div>

          {gyms.length > 0 && (
            <label className="equipment-field">
              <span>Gym</span>

              <select
                id="equipment-gym-filter"
                value={filter}
                onChange={(event) => setFilter(event.currentTarget.value)}
              >
                <option value="">All gyms</option>

                <GymOptions gyms={gyms} />
              </select>
            </label>
          )}

          {visible.length ? (
            <ul className="equipment-machine-list">
              {visible.map((m) => (
                <StationRow
                  key={m.id}
                  machine={m}
                  gym={gymById.get(m.gymId)}
                  current={selected?.id}
                  select={select}
                />
              ))}
            </ul>
          ) : (
            <p className="equipment-empty">
              {gyms.length
                ? 'Add a machine to keep its setup and photo handy.'
                : 'Add a gym to start saving its equipment.'}
            </p>
          )}
        </section>

        {selected && (
          <article
            className="panel equipment-detail"
            aria-labelledby="equipment-machine-name"
          >
            <header className="equipment-detail-heading">
              <div>
                <h2 id="equipment-machine-name" tabIndex={-1} ref={heading}>
                  {selected.name}
                </h2>

                <p>
                  {[gym?.name, gym?.location, selected.type]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <button
                className="button secondary"
                type="button"
                data-edit-machine=""
                onClick={() => edit({ kind: 'machine', machine: selected })}
              >
                Edit machine
              </button>
            </header>

            {photo && (
              <img
                className="equipment-hero"
                src={photo}
                alt={`${selected.name} at ${gym?.name ?? 'gym'}`}
              />
            )}

            {(selected.description || selected.cableTension) && (
              <dl className="equipment-facts">
                {selected.description && (
                  <div>
                    <dt>Setup and description</dt>

                    <dd>{selected.description}</dd>
                  </div>
                )}

                {selected.cableTension && (
                  <div>
                    <dt>Cable tension or pulley ratio</dt>

                    <dd>{selected.cableTension}</dd>
                  </div>
                )}
              </dl>
            )}

            <section className="equipment-detail-section">
              <h3>Assigned movements</h3>

              {movements.size > 0 ? (
                <ul className="equipment-chip-list">
                  {[...movements].map((name) => (
                    <li key={name} className="equipment-chip">
                      {name}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>
                  Assign movements to make this machine easier to find while
                  logging.
                </p>
              )}
            </section>

            <section className="equipment-detail-section">
              <h3>Suggested alternates</h3>

              {alternates.length ? (
                <ul className="equipment-machine-list">
                  {alternates.map(({ machine, reason }) => (
                    <StationRow
                      key={machine.id}
                      machine={machine}
                      gym={gymById.get(machine.gymId)}
                      reason={reason}
                      select={select}
                    />
                  ))}
                </ul>
              ) : (
                <p>
                  Machines with a matching type or movement will appear here.
                </p>
              )}
            </section>
          </article>
        )}
      </div>

      {editor && (
        <EditorDialog
          {...props}
          editor={editor}
          activeGym={filter || gym?.id || gyms[0]?.id}
          cancel={() => edit(undefined)}
          addedGym={(added) => {
            edit(undefined)
            setFilter(added.id)
            requestAnimationFrame(() => addMachine.current?.focus())
            notify('Gym saved.')
          }}
          savedMachine={(machine) => {
            edit(undefined)
            select(machine)
            notify('Machine saved.')
          }}
        />
      )}
    </>
  )
}
