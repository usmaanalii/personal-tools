# Common Gotchas

Read when troubleshooting Storybook configuration issues, story exclusion patterns, or unexpected behavior.

## Contents

1. Glob Negation Patterns for Story Exclusion
2. Testing Production Story Exclusions
3. Serving Built Storybook Locally
4. Collapsed Roots Must Be Lowercase
5. showRoots Required for collapsedRoots
6. Manager API Import Path
7. Configuration File Separation
8. Story Sort Placement
9. Tailwind Responsive Classes Check Viewport Width

## 1. Glob Negation Patterns for Story Exclusion

When excluding stories from builds (e.g., interaction tests in production), the negation pattern syntax matters:

```typescript
// ❌ WRONG - Negation prefix treated as separate path
const storyPatterns = [
  "../stories/**/*.stories.@(js|jsx|mjs|ts|tsx)",
  "!../stories/**/*.interaction.stories.*" // This fails!
];
// Warning: "No story files found for the specified pattern: .storybook/!../stories/..."

// ✅ CORRECT - Use !(pattern) within the glob
const storyPatterns = [
  "../stories/**/*.mdx",
  "../stories/**/!(*.interaction).stories.@(js|jsx|mjs|ts|tsx)"
];
```

**Why this matters:**
- Negation prefix `!` is treated as a literal path, not a modifier
- `!(*.interaction)` means "match anything except this pattern"
- Common use case: excluding interaction tests from production to avoid corporate proxies blocking XSS test vectors

**Pattern:** Use `!(excluded-part)` within the glob, not `!path/**` as a prefix.

## 2. Testing Production Story Exclusions

Storybook's dev server always forces `NODE_ENV=development`, preventing verification of production-mode exclusions:

```bash
# ❌ WRONG - NODE_ENV is overridden by dev server
NODE_ENV=production npm run storybook
# Still shows all stories including excluded ones

# ✅ CORRECT - Use build mode to verify
npm run build-storybook
# Check output in storybook-static/
```

**Why this matters:**
- Dev server (`storybook dev`) is hardcoded to development mode
- Only `storybook build` respects custom NODE_ENV for conditional story patterns
- Must build and verify static output to confirm exclusions work

## 3. Serving Built Storybook Locally

Built Storybook cannot be opened via `file://` URLs due to browser CORS restrictions:

```bash
# ❌ WRONG - CORS error
open storybook-static/index.html
# Error: "Unsafe attempt to load URL file://..."

# ✅ CORRECT - Serve over HTTP
python3 -m http.server 8080 -d storybook-static
# OR
npx serve storybook-static
```

**Why this matters:**
- Storybook loads resources dynamically, requiring HTTP protocol
- Browser security prevents `file://` cross-origin requests
- Python's HTTP server is available on macOS by default

## 4. Collapsed Roots Must Be Lowercase

```typescript
// ❌ WRONG - Won't work even though titles are capitalized
collapsedRoots: ['Admin', 'Articles']

// ✅ CORRECT - Must be lowercase
collapsedRoots: ['admin', 'articles']
```

## 5. showRoots Required for collapsedRoots

```typescript
// ❌ WRONG - collapsedRoots has no effect
addons.setConfig({
  sidebar: {
    collapsedRoots: ['admin'],
  },
});

// ✅ CORRECT - Must set showRoots: true
addons.setConfig({
  sidebar: {
    showRoots: true,
    collapsedRoots: ['admin'],
  },
});
```

## 6. Manager API Import Path

```typescript
// ❌ WRONG - This package doesn't exist for v10
import { addons } from '@storybook/manager-api';

// ✅ CORRECT - Use the main storybook package
import { addons } from 'storybook/manager-api';
```

## 7. Configuration File Separation

```typescript
// ❌ WRONG - UI config in preview.ts won't work
// preview.ts
export default {
  parameters: {
    sidebar: { collapsedRoots: ['admin'] }, // This does nothing
  },
};

// ✅ CORRECT - UI config belongs in manager.ts
// manager.ts
import { addons } from 'storybook/manager-api';
addons.setConfig({
  sidebar: { collapsedRoots: ['admin'] },
});
```

## 8. Story Sort Placement

```typescript
// ❌ WRONG - storySort in manager.ts won't work
// manager.ts
addons.setConfig({
  storySort: { order: [...] }, // This does nothing
});

// ✅ CORRECT - storySort belongs in preview.ts
// preview.ts
export default {
  parameters: {
    options: {
      storySort: { order: [...] },
    },
  },
};
```

## 9. Tailwind Responsive Classes Check Viewport Width, Not Container Width

When demonstrating mobile vs desktop responsive behavior in stories, Tailwind's media query classes (`md:hidden`, `md:flex`, etc.) check the **browser viewport width**, not the container width.

```tsx
// ❌ WRONG - max-w-[375px] doesn't trigger md:hidden
// The element with md:hidden is still hidden even though wrapped in small container
export const MobileDemo = {
  render: () => (
    <div className="max-w-[375px]">
      <Component>
        {/* This is hidden because viewport > 768px */}
        <div className="flex md:hidden">Mobile only</div>
      </Component>
    </div>
  ),
};
```

**Solutions:**

1. **Use viewport toolbar** - Add note instructing users to switch viewport:
```tsx
export const MobileDemo = {
  parameters: {
    viewport: {
      defaultViewport: 'mobile1', // Auto-switch to mobile viewport
    },
  },
  render: () => (
    <div>
      <p>⚠️ Use viewport toolbar (top) to see mobile display</p>
      <Component />
    </div>
  ),
};
```

2. **Show side-by-side** - Display both mobile and desktop variants:
```tsx
export const ResponsiveComparison = {
  render: () => (
    <div className="grid grid-cols-2 gap-4">
      <div>
        <p>📱 Mobile (needs viewport switch)</p>
        <Component /> {/* Shows mobile when viewport < 768px */}
      </div>
      <div>
        <p>🖥️ Desktop</p>
        <Component withLabel /> {/* Desktop-specific props */}
      </div>
    </div>
  ),
};
```

**Why this matters:**
- CSS media queries are global - they check window width, not element width
- Container queries (`@container`) would work but require different setup
- Users expect `max-w-[375px]` to simulate mobile, but it only controls visual width
