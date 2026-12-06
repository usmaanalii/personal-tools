# Story Coverage Philosophy

Read when deciding what stories to create, organizing multiple states, or determining if a story is redundant.

## Contents

- Story Coverage Philosophy
- Organizing Multiple States in One Story
- Avoiding Story Redundancy

## Story Coverage Philosophy

Stories showcase **intentional design variations** - states someone would deliberately use. Tests handle edge cases and error conditions.

**Philosophy:** Stories = real design states someone would intentionally use. Tests = edge cases, error handling.

**What to create stories for:**

- Default/baseline state
- Visual variants (sizes, colors, styles)
- Content variations (with/without optional elements)
- Combination states (variant + size + icon)

**What NOT to create stories for:**

- Null/undefined checks (that's for tests)
- Empty arrays already tested
- Error states unless they have unique UI
- Every possible prop combination (use controls instead)
- Defensive edge cases

**Story coverage checklist:**

- ✅ Default state, visual variations, content variations, combination states
- ❌ Skip: null checks, empty arrays already tested, error states unless they have unique UI

**Example decision tree:**

"Should I create a WithoutAuthor story?"

- Does the no-author state look different? **Yes** → Create the story
- Is it just a missing element with no layout change? **No** → Skip it, test instead

## Organizing Multiple States in One Story

When showing multiple related completion or state variations, organize them in a single story with clear visual separation rather than separate stories.

```tsx
// ✅ GOOD - Multiple states in one organized story
export const CompletionStates: Story = {
  render: () => {
    const [step1, setStep1] = useState(0)
    const [step2, setStep2] = useState(1)
    const [step3, setStep3] = useState(2)

    return (
      <div className="flex flex-col gap-12 w-full max-w-4xl">
        <div className="flex flex-col gap-4 p-6 border rounded-lg">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">First step only</h3>
            <p className="text-sm text-muted-foreground">
              User just started the flow. No steps are completed yet.
            </p>
          </div>
          <StepProgress
            steps={steps}
            currentStep={step1}
            onStepClick={setStep1}
          />
        </div>

        <div className="flex flex-col gap-4 p-6 border rounded-lg">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">Partial progress</h3>
            <p className="text-sm text-muted-foreground">
              User completed step 1 and is on step 2.
            </p>
          </div>
          <StepProgress
            steps={steps}
            currentStep={step2}
            lastCompletedStep={1}
            onStepClick={setStep2}
          />
        </div>

        <div className="flex flex-col gap-4 p-6 border rounded-lg">
          <div className="flex flex-col gap-2">
            <h3 className="text-base font-semibold">All steps accessible</h3>
            <p className="text-sm text-muted-foreground">
              User completed all steps and is on the final step.
            </p>
          </div>
          <StepProgress
            steps={steps}
            currentStep={step3}
            lastCompletedStep={2}
            onStepClick={setStep3}
          />
        </div>
      </div>
    )
  },
}

// ❌ BAD - Separate stories for related states
export const FirstStepOnly: Story = {
  /* ... */
}
export const PartialProgress: Story = {
  /* ... */
}
export const AllStepsAccessible: Story = {
  /* ... */
}
```

**When to use this pattern:**

- Multiple completion states (none → partial → complete)
- Different loading/error states
- Progressive disclosure patterns
- Before/after comparisons

**Benefits:**

- Users see all states at once for comparison
- Less navigation between stories
- Clearer relationship between states
- Easier to spot visual inconsistencies

**Structure requirements:**

- Use `gap-12` between sections for clear visual separation
- Wrap each state in bordered box (`p-6 border rounded-lg`)
- Add descriptive heading and explanation for each state
- Use plain language (not technical prop values like `lastCompletedStep=2`)
- Make each state independently interactive with its own `useState`

## Avoiding Story Redundancy

Before creating a variant story, verify it's not already covered:

**Mobile-specific stories are often redundant** when the component is already responsive and demonstrates that behavior in the main story.

```typescript
// ❌ REDUNDANT - Separate mobile story for responsive component
export const WithCharacterCountValidation: Story = {
  // Shows responsive behavior - count moves to toolbar on mobile
}

export const WithCharacterCountValidationMobile: Story = {
  // Same component, same behavior, just viewport-dependent
  // This story adds no new information
}
```

**Solution:** Update the main story's description to clarify responsive behavior and instruct users to use Storybook's viewport switcher:

```typescript
// ✅ BETTER - One story with clear responsive documentation
export const WithCharacterCountValidation: Story = {
  render: () => (
    <div>
      <p>
        📊 Character Count Validation (Responsive)
        <br />
        Desktop → Count below editor | Mobile → Count inline with toolbar (use viewport switcher)
      </p>
      <Component />
    </div>
  ),
};
```

**Check for functional redundancy** - If a new story covers the same functionality as an existing story more comprehensively, remove the less comprehensive one.

```typescript
// ❌ REDUNDANT - Narrow paste story
export const PasteHTMLCleaning: Story = {
  // Tests sanitization of pasted inline styles
}

// ✅ COMPREHENSIVE - Broader security story
export const MaliciousInputHandling: Story = {
  // Tests sanitization of all attack vectors including inline styles
  // PasteHTMLCleaning is now redundant
}
```

**Redundancy checklist:**

- Is this just viewport sizing vs actual component variation?
- Does the component already demonstrate this behavior automatically?
- Does another story cover this functionality more completely?
- Would combining stories provide better documentation?
