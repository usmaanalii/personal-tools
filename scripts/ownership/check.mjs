import { load } from 'js-yaml'
import { readFunctionInventory } from '../pages-release/functions.mjs'
import { z } from 'zod'

const text = z.string().trim().min(1)
const resources = {
  tables: z.array(text).optional(),
  views: z.array(text).optional(),
  routines: z.array(text).optional(),
  edge: text.optional(),
}
const legacy = z.strictObject({
  ...resources,
  replacement: text.optional(),
  reason: text,
  transition: text,
  removeWhen: text,
})

const ownerSchema = z
  .strictObject({
    ...resources,
    source: text.optional(),
    consumers: z.array(text).optional(),
    canonical: text.optional(),
    history: text.optional(),
    release: z.enum(['pages', 'manual']).optional(),
    procedure: text.optional(),
    kind: z.enum(['active', 'retired', 'shared']),
    purpose: text,
    legacy: legacy.optional(),
  })
  .refine((owner) =>
    owner.kind === 'shared'
      ? Array.isArray(owner.consumers)
      : Boolean(owner.source),
  )

function hasRelease(owner, name, release) {
  const selected = release.targets.some((target) => target.slug === name)

  if (owner.release === 'pages') return selected

  return (
    !selected &&
    owner.release === 'manual' &&
    release.files.includes(owner.procedure)
  )
}

function matches(id, status, kind, name) {
  if (kind === 'edge') {
    const slug = id.replaceAll('_', '-')
    const prefix = `prototype-${slug}-`

    return status === 'shared'
      ? name === slug
      : name.startsWith(prefix) &&
          /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name.slice(prefix.length))
  }

  const [schema, identifier] = name.split('(')[0].split('.')
  if (status === 'shared')
    return (
      identifier &&
      !identifier.startsWith('prototype_') &&
      snake.test(identifier) &&
      (schema === id || identifier.startsWith(`${id}_`))
    )

  const prefix = `prototype_${id}__`

  return (
    status === 'active' &&
    snake.test(schema) &&
    identifier?.startsWith(prefix) &&
    snake.test(identifier.slice(prefix.length))
  )
}

const snake = /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*$/
const kinds = ['tables', 'views', 'routines', 'edge']

export function checkOwnership(owners, actual, release) {
  for (const id of Object.keys(owners)) {
    if (!snake.test(id)) throw new Error(`invalid owner ${id}`)
  }

  for (const [id, owner] of Object.entries(owners)) {
    const result = ownerSchema.safeParse(owner)

    if (!result.success)
      throw new Error(
        `unknown or invalid owner ${id} (${kinds.flatMap((kind) => owner?.[kind] ?? []).join(', ')}): ${id}.${result.error.issues[0].path.join('.')} ${result.error.issues[0].message}`,
      )
  }

  for (const kind of kinds) {
    const names = actual[kind] ?? []
    const declared = Object.entries(owners).flatMap(([id, owner]) => {
      const aliases = [owner.legacy?.[kind] ?? []].flat()
      const resources = [owner[kind] ?? [], ...aliases].flat()

      for (const name of resources) {
        if (owner.kind === 'retired')
          throw new Error(`retired owner ${id}: ${name}`)
        if (
          kind !== 'edge' &&
          name
            .split('(')[0]
            .split('.')
            .some((part) => Buffer.byteLength(part) > 63)
        ) {
          throw new Error(`identifier exceeds 63 bytes: ${name}`)
        }
        if (kind === 'edge' && !hasRelease(owner, name, release))
          throw new Error(`missing release for ${name}`)
        if (!aliases.includes(name) && !matches(id, owner.kind, kind, name))
          throw new Error(`expected owner ${id} in ${name}`)
      }

      return resources
    })

    for (const name of names) {
      if (!declared.includes(name))
        throw new Error(`unregistered ${kind} ${name}`)
    }

    for (const name of declared) {
      if (declared.indexOf(name) !== declared.lastIndexOf(name))
        throw new Error(`duplicate ${kind} ${name}`)
      if (!names.includes(name)) throw new Error(`missing ${kind} ${name}`)
    }
  }
}

export async function readLocalInventory(files, config) {
  const release = await readFunctionInventory('working', {
    filesAt: () => files,
    readAt: () => config,
  })

  if (Object.hasOwn(release.settings, 'project_id'))
    throw new Error('Require a directory-scoped local project')

  return release
}

export async function checkRepository(source, catalog, files, config) {
  const release = await readLocalInventory(files, config)

  for (const slug of release.enabled) {
    if (!release.targets.some((target) => target.slug === slug))
      throw new Error(`missing entry for ${slug}`)
  }

  const entries = files.flatMap((path) => {
    const match = /^supabase\/functions\/([^/]+)\/index\.ts$/.exec(path)

    if (
      !match ||
      match[1].startsWith('_') ||
      ['tests', 'fixtures', 'assets'].includes(match[1])
    )
      return []

    return [match[1]]
  })
  const edge = [
    ...new Set([...entries, ...release.targets.map((target) => target.slug)]),
  ]
  const { owners } = z
    .object({
      version: z.literal(1),
      owners: z.record(z.string(), z.unknown()),
    })
    .parse(load(source))

  checkOwnership(owners, { ...catalog, edge }, release)
}
