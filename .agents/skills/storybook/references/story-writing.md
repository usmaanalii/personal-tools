# Story Writing Patterns

Read when writing stories, configuring autodocs, naming stories, or creating mock data.

## Contents

- CSF3 Format
- Autodocs Configuration Checklist
- Story Naming
- Mock Data Patterns
- Story Template

## CSF3 Format

Use Component Story Format 3 with `satisfies`:

```typescript
import type { Meta, StoryObj } from '@storybook/react';
import { Button } from './button';

const meta = {
  title: 'UI/Button',
  component: Button,
  parameters: {
    layout: 'centered',
  },
  tags: ['autodocs'],
  argTypes: {
    variant: {
      control: 'select',
      options: ['default', 'destructive', 'outline'],
      description: 'The visual style variant',
    },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {
    children: 'Button',
    variant: 'default',
  },
};
```

**Why `satisfies`?** It provides type checking while preserving literal types, giving you autocomplete and catching errors without widening types.

## Autodocs Configuration Checklist

**CRITICAL:** Stories need explicit autodocs configuration to generate documentation pages, even if specified in planning documents.

**Required meta configuration:**

```typescript
const meta = {
  title: 'Projects/AgentCard',
  component: AgentCard,
  tags: ['autodocs'], // ← Generates Docs page
  argTypes: {         // ← Adds prop descriptions to Controls and Docs
    propName: {
      description: 'Clear description of what this prop does',
    },
    state: {
      control: { type: 'radio' },
      options: ['loading', 'success', 'error'],
      description: 'Current interaction state',
    },
  },
} satisfies Meta<typeof AgentCard>;
```

**What each does:**
- `tags: ['autodocs']` - Generates automatic Docs page showing all props, types, and descriptions
- `argTypes.[prop].description` - Appears in Controls panel and Docs page
- `argTypes.[prop].control` - Customizes the control type (radio, select, text, etc.)

**Common mistake:**

```typescript
// ❌ WRONG - Missing autodocs config
const meta = {
  title: 'Projects/AgentCard',
  component: AgentCard,
  // No tags or argTypes - no documentation generated!
} satisfies Meta<typeof AgentCard>;
```

**Prevention:** Add to Definition of Done checklist:
- [ ] Storybook meta includes `tags: ['autodocs']`
- [ ] All props have descriptions in `argTypes`
- [ ] Verify Docs tab appears in Storybook UI

**Real-world impact:** a component shipped without autodocs configuration - users had no documentation until caught in review. Would have been caught by DoD checklist.

## Story Naming

Use semantic names that describe the state or variant, not generic labels:

```typescript
// ✅ GOOD - Describes what the story shows
export const Default: Story = { ... };
export const Destructive: Story = { ... };
export const WithIcon: Story = { ... };
export const Loading: Story = { ... };

// ❌ BAD - Generic, meaningless labels
export const Story1: Story = { ... };
export const Test2: Story = { ... };
export const Example: Story = { ... };
```

## Mock Data Patterns

Use factory functions for mock data:

```typescript
type Article = {
  id: string;
  title: string;
  author?: { name: string; photo?: string };
};

function createMockArticle(overrides?: Partial<Article>): Article {
  return {
    id: '1',
    title: 'Default Article Title',
    ...overrides,
  };
}

// In stories
export const Default: Story = {
  args: {
    article: createMockArticle(),
  },
};

export const WithoutAuthor: Story = {
  args: {
    article: createMockArticle({ author: undefined }),
  },
};
```

**Why factories?** DRY principle - change default mock data once, all stories update. Makes it easy to create variations with overrides.

## Story Template

```typescript
import type { Meta, StoryObj } from '@storybook/react';
import { Component } from './component';

const meta = {
  title: 'Category/Component',
  component: Component,
  tags: ['autodocs'],
} satisfies Meta<typeof Component>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Default: Story = {
  args: {},
};
```
