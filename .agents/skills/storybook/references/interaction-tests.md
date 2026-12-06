# Interaction Test Timing

Read when writing Storybook interaction tests with `play` functions, dealing with test flakiness, or considering test delays.

## Contents

- Anti-Pattern: Slowing Down Tests for Visibility
- Correct Approach: Keep Tests Fast
- If You Need Visual Demonstrations
- execCommand Requires Selected Text

## Anti-Pattern: Slowing Down Tests for Visibility

Storybook interaction tests (using `play` functions) are **automated tests first, visual demos second**. Do not add delays to make them "easier to watch" - this causes test flakiness and environment inconsistency.

```typescript
// ❌ WRONG - Adds delays to automated tests
import { userEvent as baseUserEvent, expect, within } from 'storybook/test';

const userEvent = baseUserEvent.setup({ delay: 200 });
// OR
const userEvent = baseUserEvent.setup({
  delay: process.env.NODE_ENV === "test" ? 0 : 200,
});

export const BoldToggle: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByRole("textbox");
    await userEvent.click(editor); // 200ms delay
    await userEvent.keyboard("Hello"); // 200ms per character
    // Tests now take seconds instead of milliseconds
  },
};
```

**Problems with delays:**
1. **Test flakiness** - Tests passing with delay might fail without it (timing-dependent race conditions)
2. **Environment inconsistency** - Conditional delays based on `NODE_ENV` create different behavior across environments
3. **Slow CI/CD** - Automated test suites become significantly slower
4. **False confidence** - Delays can hide real timing bugs that surface in production

## Correct Approach: Keep Tests Fast

```typescript
// ✅ CORRECT - No delays, tests run at full speed
import { expect, userEvent, within } from 'storybook/test';

export const BoldToggle: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editor = canvas.getByRole("textbox");
    await userEvent.click(editor);
    await userEvent.keyboard("Hello");
    // Fast, deterministic, reliable
  },
};
```

**Benefits:**
- Deterministic behavior across all environments
- Fast feedback loops in CI/CD
- No hidden timing dependencies
- Tests verify component responds instantly

## If You Need Visual Demonstrations

If you need slow, step-by-step demonstrations for human viewers, create **separate demonstration stories** (not tests) with explicit delays:

```typescript
// Separate file: Component.demo.stories.tsx
export const InteractiveDemo: Story = {
  name: "Interactive Demo (Slowed)",
  tags: ['demo'], // Not a test
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));
    
    await userEvent.click(canvas.getByRole("textbox"));
    await delay(1000); // Explicit pause for demonstration
    await userEvent.keyboard("Hello");
    await delay(1000);
    // Clear this is for human viewing, not testing
  },
};
```

**Key distinction:**
- **Interaction tests** (`.interaction.stories.tsx`) = Fast, automated, no delays
- **Demo stories** (`.demo.stories.tsx` or tagged `demo`) = Slowed for human viewing, not run in CI

## execCommand Requires Selected Text

When testing contentEditable formatting operations in Storybook interaction tests, `document.execCommand` behaves unreliably without selected text content, especially in CI environments.

**Context**: Interaction tests using `execCommand` for text formatting (bold, underline, lists)

**Issue**: Format toggle tests fail intermittently in CI but pass locally. The browser's `queryCommandState` returns unreliable values when there's no text content in the editor, causing `aria-pressed` assertions to fail unexpectedly.

**Solution**: Always add text content and select it before testing formatting commands.

```typescript
// ✅ CORRECT - Reliable pattern
export const BoldToggle: Story = {
  tags: ['interaction-test'],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editorTextbox = canvas.getByRole("textbox");

    await userEvent.click(editorTextbox);
    await userEvent.keyboard("Hello");  // Add content first

    const editorElement = editorTextbox as HTMLElement;
    editorElement.ownerDocument.execCommand("selectAll");  // Select before formatting

    const boldFormattingButton = canvas.getByRole("button", { name: /bold/i });

    await expect(boldFormattingButton).toHaveAttribute("aria-pressed", "false");
    
    await userEvent.click(boldFormattingButton);
    await expect(boldFormattingButton).toHaveAttribute("aria-pressed", "true");
  },
};

// ❌ WRONG - Flaky in CI
export const BoldToggle: Story = {
  tags: ['interaction-test'],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const editorTextbox = canvas.getByRole("textbox");

    await userEvent.click(editorTextbox);
    // No text content - execCommand behavior is unreliable
    
    const boldFormattingButton = canvas.getByRole("button", { name: /bold/i });
    await userEvent.click(boldFormattingButton);  // May or may not actually apply formatting
  },
};
```

**Applies to**: All formatting operations - bold, underline, italic, insertUnorderedList, insertOrderedList, createLink

**Why CI environments are more susceptible**: Timing differences and rendering behavior in headless browsers make the unreliable behavior more likely to manifest as test failures.
