import { Button } from '@scratch-pages/ui'
import { ImportReport, StudyImportForm } from '../study-import-form'
import { StudyQuestionForm } from '../study-question-form'
import type { useQuestionDraft } from './use-question-draft'

type QuestionDraft = ReturnType<typeof useQuestionDraft>

export function DraftForm({
  form,
  library,
}: {
  readonly form: QuestionDraft['form']
  readonly library: boolean
}) {
  const {
    draft,
    saving,
    saveFailed,
    reviewQuestion,
    closeDraft,
    addingLocation,
    addLocationButton,
    toggleLocation,
    removeLocation,
  } = form

  if (!draft) return null

  if (draft.importing) {
    return (
      <StudyImportForm
        busy={saving}
        saveFailed={saveFailed}
        saveDiagnostic={form.saveDiagnostic}
        onPrepare={form.clearSaveError}
        onSave={(content, id) => reviewQuestion(content, false, id)}
        onCancel={closeDraft}
      />
    )
  }

  return (
    <StudyQuestionForm
      key={draft.id}
      followUp={Boolean(draft.parentId)}
      passage={draft.word}
      words={draft.origin?.words ?? []}
      busy={saving}
      saveFailed={saveFailed}
      locationPicker={{
        edition: draft.origin?.edition ?? form.shownEdition,
        onLink: form.addLocation,
        locations: draft.locations,
        active: addingLocation,
        buttonRef: addLocationButton,
        onToggle: draft.origin && !library ? toggleLocation : undefined,
        onRemove: removeLocation,
      }}
      onSave={reviewQuestion}
      onCancel={closeDraft}
    />
  )
}

export function QuestionComparison({
  review,
}: {
  readonly review: QuestionDraft['review']
}) {
  const {
    comparison,
    comparisonHeading,
    saving,
    saveFailed,
    openMatch,
    saveComparedQuestion,
    returnToDraft,
  } = review

  if (!comparison) return null

  return (
    <section
      aria-label="Related questions"
      className="grid gap-2 rounded-ui-card border border-ui-border bg-ui-surface p-4"
    >
      <h2
        ref={comparisonHeading}
        tabIndex={-1}
        className="font-ui-heading text-lg font-semibold"
      >
        Related questions
      </h2>

      {!comparison.openedId && comparison.matches.length > 0 && (
        <ul className="grid gap-3">
          {comparison.matches.map((match) => (
            <li key={match.id}>
              <p className="wrap-anywhere font-semibold" dir="auto">
                {match.title}
              </p>

              <p className="wrap-anywhere" dir="auto">
                {match.match}
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  icon="read"
                  size="compact"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => openMatch(match.id)}
                >
                  Open existing
                </Button>

                <Button
                  icon="add"
                  size="compact"
                  variant="ghost"
                  disabled={saving}
                  onClick={() => saveComparedQuestion(match.id)}
                >
                  Add as follow-up
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {comparison.lookupFailed && (
        <p role="alert">
          Could not look up related questions. Your draft is still here.
        </p>
      )}

      {saveFailed && (
        <p role="alert">Could not save your question. Try again.</p>
      )}

      <div className="flex flex-wrap gap-2">
        {!comparison.openedId && (
          <Button disabled={saving} onClick={() => saveComparedQuestion()}>
            {comparison.lookupFailed ? 'Save without comparison' : 'Keep both'}
          </Button>
        )}

        <Button
          icon="back"
          size="compact"
          variant="ghost"
          disabled={saving}
          onClick={returnToDraft}
        >
          Return to draft
        </Button>
      </div>

      <ImportReport diagnostic={review.saveDiagnostic} />
    </section>
  )
}
