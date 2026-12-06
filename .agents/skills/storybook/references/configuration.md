# Storybook v10 Configuration

Read when setting up or troubleshooting Storybook v10 configuration files, sidebar behavior, story ordering, or imports.

## Contents

- Configuration Files
- Sidebar Configuration (collapsed categories, story ordering, initial page)
- Import Patterns for v10
- MDX Documentation Pages

## Configuration Files

Storybook v10 uses three main config files:

**`.storybook/main.ts`** - Build configuration, addons, story locations
**`.storybook/preview.ts`** - Global decorators, parameters, story sorting
**`.storybook/manager.ts`** - UI configuration, sidebar behavior, theming

The key change from v8: **UI configuration moved to manager.ts**, not preview.ts.

## Sidebar Configuration

### Collapsed Categories

To have categories collapsed by default, configure in `manager.ts`:

```typescript
import { addons } from 'storybook/manager-api';

addons.setConfig({
  sidebar: {
    showRoots: true,
    collapsedRoots: ['admin', 'articles', 'components', 'ui'],
  },
});
```

**Critical gotcha:** Root IDs must be **lowercase** even if your story titles use capitalized names. So `title: "Admin/ProjectsTable"` requires `collapsedRoots: ['admin']`, not `['Admin']`.

**Why lowercase?** Storybook normalizes category names to lowercase for matching. This inconsistency is easy to miss and will silently fail if you use capitalized names.

### Story Ordering

Control category order and sorting in `preview.ts`:

```typescript
const preview: Preview = {
  parameters: {
    options: {
      storySort: {
        order: ['Introduction', 'Admin', 'Articles', 'Components', 'UI'],
        method: 'alphabetical',
      },
    },
  },
};
```

**What this does:**
- `order` array defines top-level category sequence
- `method: 'alphabetical'` sorts children within each category alphabetically
- Categories not in `order` appear after, sorted alphabetically

### Initial Page

Set which story loads by default:

```typescript
// In manager.ts
addons.setConfig({
  initialActive: 'introduction--docs',
});
```

The story ID format is `<category>--<story-name>`. For an Introduction.mdx file, the ID is `introduction--docs`.

## Import Patterns for v10

Storybook v10 consolidated packages. Use these import paths:

```typescript
// Manager API (for manager.ts)
import { addons } from 'storybook/manager-api';

// Story types
import type { Meta, StoryObj } from '@storybook/react'; // or your framework

// Test utilities
import { expect, userEvent, within } from 'storybook/test';
```

**What changed from v8:**
- No separate `@storybook/manager-api` package - it's in the main `storybook` package
- No separate `@storybook/blocks` package - blocks are framework-specific now
- Test utilities moved to `storybook/test` instead of separate testing packages

**Common migration errors:**
- Trying to install `@storybook/manager-api` separately (causes peer dependency conflicts)
- Using `@storybook/blocks` imports (doesn't exist in v10)
- Looking for `storybook/internal/blocks` (also doesn't exist)

## MDX Documentation Pages

Plain MDX files work without special imports in v10:

```markdown
# Component Library

Welcome to our component library.

## Structure

- **Admin** - Administrative components
- **UI** - Design system primitives
```

Just save as `.mdx` in your stories directory. No `<Meta>` tags needed for simple docs pages.

## Essential Config Template

**`.storybook/manager.ts`**
```typescript
import { addons } from 'storybook/manager-api';

addons.setConfig({
  sidebar: {
    showRoots: true,
    collapsedRoots: ['category1', 'category2'], // lowercase!
  },
  initialActive: 'introduction--docs',
});
```

**`.storybook/preview.ts`**
```typescript
import type { Preview } from '@storybook/react';

const preview: Preview = {
  parameters: {
    options: {
      storySort: {
        order: ['Introduction', 'Category1', 'Category2'],
        method: 'alphabetical',
      },
    },
  },
};

export default preview;
```
