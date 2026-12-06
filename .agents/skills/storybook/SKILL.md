---
name: storybook
description: Storybook v10+ configuration, organization, and story writing patterns. Use when the user mentions Storybook, is writing stories, configuring sidebar/organization, troubleshooting Storybook issues, or migrating from v8 to v10. Also use when organizing component documentation or setting up design system showcases.
---

# Storybook

This skill covers Storybook v10+ configuration, organization patterns, and story writing conventions.

## When to Use This Skill

- Configuring Storybook sidebar (ordering, collapsed state, navigation)
- Writing or organizing stories (CSF3 format, naming, structure)
- Troubleshooting Storybook v10 issues
- Migrating from Storybook v8 to v10
- Setting up story organization for design systems

## Core Principles

### Configuration Architecture

Storybook v10 uses three main config files:
- **`.storybook/main.ts`** - Build configuration, addons, story locations
- **`.storybook/preview.ts`** - Global decorators, parameters, story sorting
- **`.storybook/manager.ts`** - UI configuration, sidebar behavior, theming

**Key v10 change:** UI configuration moved to manager.ts, not preview.ts.

### Story Format

Use Component Story Format 3 (CSF3) with `satisfies` for type safety:

```typescript
import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './button';

const meta = {
  title: 'UI/Button',
  component: Button,
  tags: ['autodocs'],
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: { children: 'Button' },
};
```

### Autodocs Requirements

**CRITICAL:** Every story needs autodocs configuration to generate documentation:

```typescript
const meta = {
  title: 'Category/Component',
  component: Component,
  tags: ['autodocs'],        // ← Generates Docs page
  argTypes: {                // ← Prop descriptions
    propName: {
      description: 'What this prop does',
    },
  },
} satisfies Meta<typeof Component>;
```

Add to Definition of Done:
- [ ] Meta includes `tags: ['autodocs']`
- [ ] All props have descriptions in `argTypes`
- [ ] Docs tab appears in Storybook UI

### Story Coverage Philosophy

**Stories = intentional design variations.** Tests = edge cases.

**Create stories for:**
- Default/baseline state
- Visual variants (sizes, colors, styles)
- Content variations (with/without optional elements)

**Skip stories for:**
- Null/undefined checks (test these instead)
- Empty arrays already tested
- Error states unless they have unique UI
- Every possible prop combination (use controls)

**Decision tree:** "Does this state look visually different?" Yes → story. No → test.

### Story Naming

Use semantic names that describe the state:

```typescript
// ✅ GOOD
export const Default: Story = { ... };
export const WithIcon: Story = { ... };
export const Loading: Story = { ... };

// ❌ BAD
export const Story1: Story = { ... };
export const Example: Story = { ... };
```

## Quick Configuration

### Sidebar: Collapsed Categories

In `manager.ts`:

```typescript
import { addons } from 'storybook/manager-api';

addons.setConfig({
  sidebar: {
    showRoots: true,
    collapsedRoots: ['admin', 'articles'], // lowercase!
  },
});
```

**Gotcha:** Root IDs must be lowercase even if titles are capitalized.

### Story Ordering

In `preview.ts`:

```typescript
const preview: Preview = {
  parameters: {
    options: {
      storySort: {
        order: ['Introduction', 'Admin', 'Articles', 'UI'],
        method: 'alphabetical',
      },
    },
  },
};
```

### Import Paths (v10)

```typescript
// Manager API
import { addons } from 'storybook/manager-api';

// Story types
import type { Meta, StoryObj } from '@storybook/react';

// Test utilities
import { expect, userEvent, within } from 'storybook/test';
```

**Don't use:** `@storybook/manager-api`, `@storybook/blocks` (don't exist in v10).

## Interactive Stories

For components with async states (loading/success/error), create **interactive stories** that show transitions:

```typescript
export const InteractiveDemo = {
  render: function InteractiveComponent() {
    const [state, setState] = useState<'loading' | 'success' | 'error'>('success');

    const simulateRequest = (shouldFail: boolean) => {
      setState('loading');
      setTimeout(() => setState(shouldFail ? 'error' : 'success'), 1500);
    };

    return (
      <div>
        <div className="flex gap-2 mb-4">
          <Button onClick={() => simulateRequest(false)}>Success</Button>
          <Button onClick={() => simulateRequest(true)}>Error</Button>
        </div>
        <AsyncComponent state={state} />
      </div>
    );
  },
};
```

## Mock Data Pattern

Use factory functions:

```typescript
function createMockArticle(overrides?: Partial<Article>): Article {
  return {
    id: '1',
    title: 'Default Title',
    ...overrides,
  };
}

export const Default: Story = {
  args: { article: createMockArticle() },
};

export const WithoutAuthor: Story = {
  args: { article: createMockArticle({ author: undefined }) },
};
```

## Critical Gotchas

### 1. Collapsed Roots: Lowercase + showRoots

```typescript
// ❌ WRONG
collapsedRoots: ['Admin']

// ❌ WRONG - Missing showRoots
addons.setConfig({
  sidebar: { collapsedRoots: ['admin'] },
});

// ✅ CORRECT
addons.setConfig({
  sidebar: {
    showRoots: true,
    collapsedRoots: ['admin'],
  },
});
```

### 2. Configuration File Separation

**UI config → manager.ts**
**Story sorting → preview.ts**

```typescript
// ❌ WRONG - sidebar in preview.ts does nothing
// preview.ts
export default {
  parameters: {
    sidebar: { collapsedRoots: ['admin'] },
  },
};

// ✅ CORRECT - sidebar in manager.ts
// manager.ts
addons.setConfig({
  sidebar: { collapsedRoots: ['admin'] },
});
```

### 3. Interaction Tests: No Delays

Don't slow down `play` functions for visibility - causes flakiness:

```typescript
// ❌ WRONG
const userEvent = baseUserEvent.setup({ delay: 200 });

// ✅ CORRECT
import { userEvent, expect, within } from 'storybook/test';
// No delay - fast, reliable tests
```

For demonstrations, create separate demo stories with explicit `setTimeout`.

### 4. Security Stories: Use the Component

Never use `dangerouslySetInnerHTML` in security demonstration stories:

```typescript
// ❌ DANGEROUS - Executes XSS
<div dangerouslySetInnerHTML={{ __html: maliciousHTML }} />

// ✅ CORRECT - Passes through component's sanitization
<RichTextEditor value={maliciousHTML} onChange={setValue} />
```

### 5. Glob Negation for Story Exclusion

```typescript
// ❌ WRONG
stories: [
  "../stories/**/*.stories.tsx",
  "!../stories/**/*.interaction.stories.*"
];

// ✅ CORRECT
stories: [
  "../stories/**/!(*.interaction).stories.tsx"
];
```

Use `!(pattern)` within the glob, not `!path` as prefix.

## Organization

Organize by domain first, then shared components:

```
stories/
├── Introduction.mdx
├── Admin/           ← Domain categories first
├── Articles/
├── Components/      ← Shared components last
└── UI/
```

Use `storySort.order` in preview.ts to enforce hierarchy.

## Migration from v8

**Key changes:**
1. Manager API: `@storybook/manager-api` → `storybook/manager-api`
2. No `@storybook/blocks` - use plain MDX
3. Test utilities: separate packages → `storybook/test`
4. UI config strictly in manager.ts

**Checklist:**
- [ ] Move UI config from preview.ts to manager.ts
- [ ] Update import paths
- [ ] Remove `@storybook/blocks` imports
- [ ] Lowercase `collapsedRoots` + add `showRoots: true`

## References

Detailed guidance in reference files (read on demand):

- [configuration.md](references/configuration.md) — read when setting up config files, sidebar behavior, imports, or MDX pages
- [story-writing.md](references/story-writing.md) — read when writing stories, configuring autodocs, naming stories, or creating mock data
- [story-coverage.md](references/story-coverage.md) — read when deciding what stories to create, organizing multiple states, or checking for redundancy
- [interactive-stories.md](references/interactive-stories.md) — read when creating stories for async components, setting up responsive layouts, or clarifying customization boundaries
- [security-stories.md](references/security-stories.md) — read when demonstrating XSS protection or input sanitization
- [interaction-tests.md](references/interaction-tests.md) — read when writing interaction tests, dealing with flakiness, or testing contentEditable formatting
- [gotchas.md](references/gotchas.md) — read when troubleshooting configuration issues, story exclusion patterns, or unexpected behavior
- [migration-v8-v10.md](references/migration-v8-v10.md) — read when migrating from Storybook v8 to v10
- [organization.md](references/organization.md) — read when organizing story files or choosing category structure
