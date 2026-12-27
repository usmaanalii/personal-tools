import assert from 'node:assert/strict'
import { test } from 'node:test'
import { collectQaf } from './collect-qaf.mjs'

function buildHost() {
  const project = { projectKind: 'chatgpt', label: 'Qaf', projectId: 'study' }

  return {
    listProjects: async () => ({ projects: [project] }),
    listThreads: async ({ source, mode, projectId, cursor }) => {
      assert.equal(source, 'chatgpt')
      assert.equal(mode, 'history')
      assert.equal(projectId, project.projectId)

      return {
        threads: [{ projectId, id: cursor ?? 'first', title: 'Study' }],
        nextCursor: cursor ? null : 'second',
      }
    },
    readThread: async ({ threadId, cursor, includeOutputs }) => {
      assert.equal(includeOutputs, false)

      return {
        thread: { id: threadId },
        page: {
          order: 'newest_first',
          hasMore: !cursor,
          nextCursor: cursor ? null : 'older',
        },
        turns: [
          {
            id: cursor ?? 'latest',
            status: 'completed',
            items: [
              {
                type: 'userMessage',
                content: [{ type: 'text', text: 'سؤال' }],
              },
              { type: 'agentMessage', id: cursor ?? 'answer', text: 'جواب' },
            ],
          },
        ],
      }
    },
  }
}

test('collects both Qaf history pages with each conversation in reading order and unclassified turns held for review', async () => {
  const host = buildHost()

  const batch = await collectQaf(host)

  assert.equal(batch.project, 'Qaf')
  assert.equal(batch.version, 1)
  assert.deepEqual(
    batch.conversations.map((chat) => chat.id),
    ['first', 'second'],
  )
  assert.deepEqual(
    batch.conversations[1].turns,
    ['older', 'answer'].map((id) => ({
      id,
      question: 'سؤال',
      answer: 'جواب',
      kind: 'Review',
      references: [],
    })),
  )
})

test('rejects a mixed project listing before reading any conversation', async (context) => {
  const host = buildHost()
  const readThread = context.mock.fn(host.readThread)
  const listThreads = async () => ({
    threads: [
      { projectId: 'study', id: 'ok' },
      { projectId: 'another', id: 'foreign' },
    ],
  })

  await assert.rejects(
    collectQaf({ ...host, listThreads, readThread }),
    /outside Qaf/,
  )

  assert.equal(readThread.mock.callCount(), 0)
})

test('applies proposed passage links to the selected answers and keeps unanswered prompts for review', async () => {
  const host = buildHost()
  const readThread = async (options) => {
    const page = await host.readThread(options)

    if (options.cursor) return page

    return {
      ...page,
      turns: [
        {
          id: 'unfinished',
          status: 'inProgress',
          items: [
            { type: 'userMessage', content: [{ type: 'text', text: 'توضيح' }] },
          ],
        },
        ...page.turns,
      ],
    }
  }
  const classify = ({ id }) =>
    id === 'older'
      ? { kind: 'Question', references: ['1:1'] }
      : { kind: 'Follow-up', parentId: 'older', references: ['1:1'] }

  const batch = await collectQaf({ ...host, readThread }, classify)

  assert.deepEqual(batch.conversations[0].turns, [
    {
      id: 'older',
      question: 'سؤال',
      answer: 'جواب',
      kind: 'Question',
      references: ['1:1'],
    },
    {
      id: 'answer',
      question: 'سؤال',
      answer: 'جواب',
      kind: 'Follow-up',
      parentId: 'older',
      references: ['1:1'],
    },
    {
      id: 'unfinished',
      question: 'توضيح',
      answer: '',
      kind: 'Review',
      references: [],
    },
  ])
})

test('rejects history returned for the wrong conversation', async () => {
  const host = buildHost()
  const readThread = async (options) => ({
    ...(await host.readThread(options)),
    thread: { id: 'unrelated' },
  })

  await assert.rejects(
    collectQaf({ ...host, readThread }),
    /Unexpected conversation/,
  )
})

test('reads the Qaf batch through the assistant history tools and returns the proposed references', async () => {
  const host = buildHost()
  const respond = (read) => async (options) => ({
    content: [{ type: 'text', text: JSON.stringify(await read(options)) }],
  })
  const tools = {
    mcp__codex_app__list_projects: respond(host.listProjects),
    mcp__codex_app__list_threads: respond(host.listThreads),
    mcp__codex_app__read_thread: respond(host.readThread),
  }

  const { collectQafFromAssistant } = await import('./collect-qaf.mjs')
  const batch = await collectQafFromAssistant(tools, () => ({
    kind: 'Question',
    references: ['1:1'],
  }))

  assert.deepEqual(
    batch.conversations.map((chat) => chat.id),
    ['first', 'second'],
  )
  assert.deepEqual(batch.conversations[0].turns[0].references, ['1:1'])
})

test('prepares version 2 from ordered proposals without replacing source identifiers or the original answer', async () => {
  const blocks = [{ kind: 'heading', text: 'عنوان', origin: 'original' }]

  const batch = await collectQaf(buildHost(), () => ({
    id: 'changed',
    answer: 'changed',
    kind: 'Question',
    references: ['1:1'],
    blocks,
  }))

  assert.equal(batch.version, 2)
  assert.equal(batch.project, 'Qaf')
  assert.equal(batch.conversations[0].id, 'first')
  assert.deepEqual(batch.conversations[0].turns[0], {
    id: 'older',
    question: 'سؤال',
    answer: 'جواب',
    kind: 'Question',
    references: ['1:1'],
    blocks,
  })
})
