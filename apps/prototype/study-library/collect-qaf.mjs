export async function collectQaf(
  { listProjects, listThreads, readThread },
  classify,
) {
  const { projects } = await listProjects()
  const matches = projects.filter(
    (project) => project.projectKind === 'chatgpt' && project.label === 'Qaf',
  )

  if (matches.length !== 1 || !matches[0].projectId)
    throw new Error('Choose one private Qaf project.')

  const { projectId } = matches[0]

  async function pages(read) {
    const seen = new Set()
    const rows = []
    let cursor

    do {
      if (seen.has(cursor)) throw new Error('History page repeated.')

      seen.add(cursor)
      const page = await read(cursor)
      rows.push(...page.items)
      cursor = page.nextCursor
    } while (cursor)

    return rows
  }

  const threads = await pages(async (cursor) => {
    const { threads, nextCursor } = await listThreads({
      source: 'chatgpt',
      mode: 'history',
      projectId,
      limit: 50,
      cursor,
    })

    return { items: threads, nextCursor }
  })

  if (threads.some((thread) => !thread.id || thread.projectId !== projectId))
    throw new Error('Conversation outside Qaf.')

  const conversations = await Promise.all(
    threads.map(async (thread) => {
      const turns = await pages(async (cursor) => {
        const result = await readThread({
          threadId: thread.id,
          cursor,
          includeOutputs: false,
          turnLimit: 10,
          itemLimit: 100,
          maxOutputCharsPerItem: 20000,
        })

        if (result.thread.id !== thread.id)
          throw new Error('Unexpected conversation.')

        return { items: result.turns, nextCursor: result.page.nextCursor }
      })

      return {
        id: thread.id,
        title: thread.title,
        turns: turns.reverse().map((turn) => {
          const prompts = turn.items.filter(
            (item) => item.type === 'userMessage',
          )
          const answers = turn.items.filter(
            (item) => item.type === 'agentMessage',
          )
          const question =
            prompts[0]?.content
              ?.filter((part) => part.type === 'text')
              .map((part) => part.text)
              .join('\n') ?? ''
          const answer = answers[0]?.text ?? ''
          const id = answers[0]?.id ?? turn.id
          const row = { id, question, answer }

          if (
            turn.status !== 'completed' ||
            prompts.length !== 1 ||
            answers.length !== 1 ||
            !answer ||
            !question
          )
            return { ...row, kind: 'Review', references: [] }

          const proposal = classify?.({ ...row, threadId: thread.id })

          return {
            ...row,
            kind: proposal?.kind ?? 'Review',
            references: proposal?.references ?? [],
            ...(Array.isArray(proposal?.blocks) && { blocks: proposal.blocks }),
            ...(proposal?.parentId && { parentId: proposal.parentId }),
          }
        }),
      }
    }),
  )

  const ordered = conversations.some((chat) =>
    chat.turns.some((turn) => 'blocks' in turn),
  )

  return { version: ordered ? 2 : 1, project: 'Qaf', conversations }
}

export function collectQafFromAssistant(tools, classify) {
  function reader(call) {
    return async (options = {}) => {
      const result = await call(options)

      if (result.isError || result.content[0]?.type !== 'text')
        throw new Error('ChatGPT history unavailable.')

      return JSON.parse(result.content[0].text)
    }
  }

  return collectQaf(
    {
      listProjects: reader(tools.mcp__codex_app__list_projects),
      listThreads: reader(tools.mcp__codex_app__list_threads),
      readThread: reader(tools.mcp__codex_app__read_thread),
    },
    classify,
  )
}
