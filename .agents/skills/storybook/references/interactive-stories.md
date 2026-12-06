# Interactive Stories for Async Components

Read when creating stories for components with loading/success/error states, setting up responsive layouts, or clarifying customization boundaries.

## Contents

- Interactive Stories Pattern
- Stable Width with Responsive Shrinking
- Responsive Story Controls
- Clarifying Customization Boundaries

## Interactive Stories Pattern

Components with loading/success/error states need **interactive stories** that demonstrate state transitions, not just static snapshots.

```typescript
import { useState } from "react";

export const InteractiveDemo = {
  render: function InteractiveComponent() {
    type State = "loading" | "success" | "error";
    const [state, setState] = useState<State>("success");

    const simulateRequest = (shouldFail: boolean) => {
      setState("loading");
      setTimeout(() => {
        setState(shouldFail ? "error" : "success");
      }, 1500);
    };

    return (
      <div>
        {/* Control buttons */}
        <div className="flex gap-2 mb-4">
          <Button onClick={() => simulateRequest(false)}>
            Trigger Success
          </Button>
          <Button onClick={() => simulateRequest(true)}>
            Trigger Error
          </Button>
        </div>

        {/* Component with state */}
        <AsyncComponent state={state}>
          Content here
        </AsyncComponent>
      </div>
    );
  },
};
```

**Why interactive stories matter:**

- Shows real-world behavior (users see transitions, not just snapshots)
- Demonstrates timing and animation
- Helps designers understand async UX patterns
- Makes loading/error states testable in isolation

## Stable Width with Responsive Shrinking

For containers that need fixed width but should shrink on narrow viewports, use **CSS Grid with minmax**:

```typescript
export const InteractiveDemo = {
  decorators: [
    (Story: React.ComponentType) => (
      <div className="grid" style={{ gridTemplateColumns: "minmax(0, 424px)" }}>
        <Story />
      </div>
    ),
  ],
  render: () => {
    // Interactive story content
  },
};
```

**Why CSS Grid?**

- `w-[424px] max-w-full` doesn't work - fixed width overrides `max-w-full`
- `w-full max-w-[424px]` allows content to dictate width (width changes as content changes)
- `minmax(0, 424px)` in grid column: max 424px, shrinks to fit container below that
- Width stays stable across content changes while remaining responsive

```typescript
// ❌ WRONG - Width changes as content changes
<div className="w-full max-w-[424px]">
  <Story />
</div>

// ❌ WRONG - Fixed width, not responsive
<div className="w-[424px] max-w-full">
  <Story />
</div>

// ✅ CORRECT - Stable width that shrinks responsively
<div className="grid" style={{ gridTemplateColumns: "minmax(0, 424px)" }}>
  <Story />
</div>
```

## Responsive Story Controls

Interactive controls should adapt to mobile viewports:

```typescript
<div className="flex flex-col sm:flex-row gap-2">
  <Button 
    size="sm" 
    className="w-full sm:w-auto" 
    onClick={handleAction}
  >
    Trigger Action
  </Button>
</div>
```

**Why responsive controls?**

- `flex-col` on mobile: Buttons stack vertically
- `w-full` on mobile: Full-width buttons = better touch targets
- `sm:flex-row` on desktop: Buttons inline horizontally
- `sm:w-auto` on desktop: Natural button width

## Clarifying Customization Boundaries

Add non-technical notes to distinguish fixed component parts from customizable content:

```typescript
export const InteractiveDemo = {
  render: () => (
    <div>
      <div className="bg-muted p-4">
        <p className="text-sm mb-3">Simulate state transitions:</p>
        <div className="flex gap-2">
          <Button>Success</Button>
          <Button variant="destructive">Error</Button>
        </div>
        
        {/* Clarifying note */}
        <p className="text-xs text-muted-foreground mt-3 border-t pt-3">
          <strong>Note:</strong> The loading animation is built into the component. 
          The error message shown here is just an example—you can customize it to 
          show any error content you need.
        </p>
      </div>
      
      <AsyncComponent {...props} />
    </div>
  ),
};
```

**Why clarifying notes matter:**

- Prevents designers thinking examples are hardcoded
- Makes customization boundaries explicit
- Uses non-technical language (not "via errorContent prop")
- Separated visually (border-t, smaller text)
