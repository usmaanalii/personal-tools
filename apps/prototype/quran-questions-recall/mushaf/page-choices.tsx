import { Button, DialogClose, DialogTitle, IconButton } from '@scratch-pages/ui'
import { openingWordLimit } from '../verify-sequence'
import type { Groups } from './protected-page'
import { exposesAnswer, exposesOccurrence } from './recall-targets'

type Prompt = Groups[number]['prompts'][number]

function getChoices({ reference, prompts }: Groups[number]) {
  return prompts
    .filter((prompt) => prompt.eligible)
    .map((prompt) => ({ reference, prompt }))
}

export type Queue = Readonly<ReturnType<typeof getChoices>>

export function getPageQueue(groups: Groups) {
  const linked = groups.flatMap(getChoices)

  return linked.filter(
    ({ prompt }, index) =>
      linked.findIndex(
        (item) => item.prompt.question.id === prompt.question.id,
      ) === index,
  )
}

export function getQuestionCount(count: number) {
  return `${count} ${count === 1 ? 'question' : 'questions'}`
}

export function wouldReveal(
  text: string,
  groups: Groups,
  targets: readonly Prompt[],
) {
  const refs = new Set(targets.flatMap((target) => target.refs))

  return exposesAnswer(
    text,
    groups.flatMap((group) => group.words).filter((word) => refs.has(word.ref)),
    targets.map((target) => target.saved.entry.recall.reveal),
  )
}

export function getPrompt(choice: Prompt, groups: Groups) {
  const { saved } = choice

  if (
    'steps' in choice ||
    ('hits' in saved && exposesOccurrence(saved)) ||
    wouldReveal(
      saved.entry.recall.prompt,
      groups,
      groups.flatMap((group) => group.prompts),
    )
  )
    return 'Prompt hidden'

  return 'prompt' in choice ? choice.prompt : saved.entry.recall.prompt
}

export function PageChoices({
  groups,
  number,
  queue,
  start,
}: {
  readonly groups: Groups
  readonly number: number
  readonly queue: Queue
  readonly start: (scope: Queue) => void
}) {
  return (
    <div className="col-span-full mx-auto grid w-full max-w-xl grid-rows-[auto_minmax(0,1fr)_auto] gap-2 p-3">
      <div className="flex items-center justify-between">
        <DialogTitle className="m-0 text-xl">Page {number}</DialogTitle>

        <DialogClose asChild>
          <IconButton icon="close" label="Close practice" />
        </DialogClose>
      </div>

      <div className="grid gap-2 overflow-auto p-1">
        {groups.map((group) => {
          const choices = getChoices(group)

          if (!choices.length) return null

          const { reference, words, prompts } = group
          const opening = words
            .slice(0, openingWordLimit)
            .map((word) =>
              prompts.some((prompt) => prompt.refs.includes(word.ref))
                ? '…'
                : word.text,
            )
            .join(' ')
          const count = `${reference} · ${getQuestionCount(choices.length)}`

          return (
            <div
              key={reference}
              className="grid gap-2 border-t border-ui-border pt-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                {choices.length > 1 ? (
                  <Button
                    variant="outline"
                    size="compact"
                    onClick={() => start(choices)}
                  >
                    Practise {count}
                  </Button>
                ) : (
                  <bdi className="text-sm text-ui-muted">{count}</bdi>
                )}

                <span dir="rtl" lang="ar" className="text-xl leading-loose">
                  {opening}
                </span>
              </div>

              {choices.map((choice, index) => {
                const label = getPrompt(choice.prompt, groups)

                return (
                  <Button
                    key={choice.prompt.question.id}
                    variant="ghost"
                    className="justify-start! text-start wrap-anywhere"
                    onClick={() => start([choice])}
                  >
                    <bdi>
                      {label === 'Prompt hidden'
                        ? `Question ${index + 1} · ${reference}`
                        : label}
                    </bdi>
                  </Button>
                )
              })}
            </div>
          )
        })}
      </div>

      <Button onClick={() => start(queue)}>Practise page</Button>
    </div>
  )
}
