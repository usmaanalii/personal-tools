import { randomInt } from 'node:crypto'
import { expect, test } from 'vitest'
import { createUser, request, signIn } from '../../tests/local-stack.ts'

const table = '/rest/v1/prototype_reading_lab__entries'
const rpc = '/rest/v1/rpc/prototype_reading_lab__save_entry'

async function createEntry() {
  const owner = await signIn(await createUser())
  const entry = {
    id: randomInt(1, 2 ** 31),
    user_id: owner.userId,
    note: 'original',
  }

  const response = await request(table, owner.token, 'POST', entry)

  expect(response.status).toBe(201)

  return { owner, entry, path: `${table}?id=eq.${entry.id}` }
}

test('the owner edits a note through the RPC and reads the persisted change', async () => {
  const { owner, entry, path } = await createEntry()
  const content = 'edited'

  const saved = await request(rpc, owner.token, 'POST', {
    entry_id: entry.id,
    owner_id: owner.userId,
    content,
  })
  const read = await request(path, owner.token)

  for (const response of [saved, read]) {
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('application/json')
    expect(await response.json()).toEqual([{ ...entry, note: content }])
  }
})

test('a different user gets empty reads and edits while the owner retains the note', async () => {
  const { owner, entry, path } = await createEntry()
  const other = await signIn(await createUser())

  const read = await request(path, other.token)
  const edit = await request(path, other.token, 'PATCH', { note: 'changed' })
  const save = await request(rpc, other.token, 'POST', {
    entry_id: entry.id,
    owner_id: other.userId,
    content: 'taken',
  })
  const retained = await request(path, owner.token)

  expect(read.status).toBe(200)
  expect(await read.json()).toEqual([])
  expect(edit.status).toBe(204)
  expect(save.status).toBe(200)
  expect(await save.json()).toEqual([])
  expect(retained.status).toBe(200)
  expect(await retained.json()).toEqual([entry])
})

test('forging and reassigning ownership return 403 and preserve the owner’s rows', async () => {
  const { owner, entry, path } = await createEntry()
  const other = await signIn(await createUser())

  const forged = await request(table, other.token, 'POST', {
    ...entry,
    id: -entry.id,
  })
  const reassigned = await request(path, owner.token, 'PATCH', {
    user_id: other.userId,
  })
  const transferred = await request(rpc, owner.token, 'POST', {
    entry_id: entry.id,
    owner_id: other.userId,
    content: 'transfer',
  })
  const retained = await request(table, owner.token)

  for (const response of [forged, reassigned, transferred]) {
    expect(response.status).toBe(403)
    expect(await response.json()).toMatchObject({ code: '42501' })
  }

  expect(await retained.json()).toEqual([entry])
})

test('anonymous table and RPC requests are denied and leave the note unchanged', async () => {
  const { owner, entry, path } = await createEntry()

  const read = await request(path)
  const edit = await request(path, undefined, 'PATCH', { note: 'anonymous' })
  const save = await request(rpc, undefined, 'POST', {
    entry_id: entry.id,
    owner_id: entry.user_id,
    content: 'anonymous',
  })
  const retained = await request(path, owner.token)

  for (const response of [read, edit, save]) {
    expect(response.status).toBe(401)
    expect(await response.json()).toMatchObject({ code: '42501' })
  }

  expect(await retained.json()).toEqual([entry])
})
