import { useRef, useState } from 'react'
import { Button } from '@scratch-pages/ui'

const numbers = new Intl.NumberFormat('ar-EG')

export function QafQuiz({
  questions,
  kind = 'excerpt',
}: {
  readonly questions: readonly {
    readonly prompt: string
    readonly choices: readonly string[]
    readonly answer: string
  }[]
  readonly kind?: 'excerpt' | 'original' | 'generated' | 'reconstructed'
}) {
  const [answers, setAnswers] = useState<readonly string[]>([])
  const [index, setIndex] = useState(0)
  const prompt = useRef<HTMLParagraphElement>(null)
  const current = questions[index]
  const choice = answers[index]

  if (!current) return null

  const complete = answers.length === questions.length
  const score = answers.filter(
    (answer, i) => answer === questions[i]?.answer,
  ).length
  const title = {
    excerpt: 'اختبار مولّد من نص الآيتين',
    original: 'الاختبار الأصلي',
    generated: 'تمرين بديل مولّد',
    reconstructed: 'اختبار مستعاد',
  }[kind]
  const correction =
    kind === 'excerpt' ? 'الصواب في المقطع المعروض' : 'الإجابة الصحيحة'
  const feedback =
    choice === current.answer
      ? 'إجابة صحيحة'
      : `${correction}: ${current.answer}`

  function advance() {
    if (complete) setAnswers([])

    setIndex(complete ? 0 : index + 1)
    prompt.current?.focus()
  }

  return (
    <section
      aria-label={title}
      lang="ar"
      dir="rtl"
      className="grid gap-3 rounded-2xl border border-ui-border p-4"
    >
      <div className="flex flex-wrap justify-between gap-2">
        <strong>{title}</strong>

        <span>
          {numbers.format(index + 1)} من {numbers.format(questions.length)}
        </span>
      </div>

      <progress
        className="w-full accent-ui-primary"
        aria-label="الأسئلة المجابة"
        value={answers.length}
        max={questions.length}
      />

      <p ref={prompt} tabIndex={-1} className="text-center">
        {kind === 'excerpt' ? (
          <>
            في أيّ المقطعين وردت كلمة
            <strong className="block text-2xl leading-loose">
              {current.prompt}
            </strong>
          </>
        ) : (
          current.prompt
        )}
      </p>

      {current.choices.map((label) => (
        <Button
          key={label}
          variant={label === choice ? 'primary' : 'outline'}
          aria-pressed={label === choice}
          aria-disabled={Boolean(choice)}
          onClick={() => {
            if (!choice) setAnswers([...answers, label])
          }}
        >
          {label}
        </Button>
      ))}

      <p role="status">
        {choice && feedback}

        {complete &&
          ' · النتيجة ' +
            numbers.format(score) +
            ' من ' +
            numbers.format(questions.length)}
      </p>

      {choice && (
        <Button onClick={advance}>
          {complete ? 'إعادة الاختبار' : 'التالي'}
        </Button>
      )}
    </section>
  )
}
