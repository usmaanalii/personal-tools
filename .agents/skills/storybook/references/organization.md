# Organization Patterns

Read when organizing story files, deciding on category structure, or choosing between co-located vs separate story files.

## Category Structure

Organize stories by domain, then by type:

```
stories/
├── Introduction.mdx
├── Admin/
│   ├── ProjectsTable.stories.tsx
│   └── ProfilesTable.stories.tsx
├── Articles/
│   ├── Card.stories.tsx
│   └── ArticleDetailView.stories.tsx
├── Components/
│   ├── MentionInput.stories.tsx
│   └── StatusDropdown.stories.tsx
└── UI/
    ├── Button.stories.tsx
    ├── Card.stories.tsx
    └── Input.stories.tsx
```

**Rationale:** Domain categories (Admin, Articles) come first because they're what users navigate by. Shared components (Components, UI) come last because they're building blocks.

Use `storySort.order` in preview.ts to enforce this hierarchy.

## Story File Location

Co-locate stories with components or keep them separate - both work:

**Co-located:**

```
components/
├── Button/
│   ├── Button.tsx
│   ├── Button.test.tsx
│   └── Button.stories.tsx
```

**Separate:**

```
components/Button/
├── Button.tsx
└── Button.test.tsx

stories/UI/
└── Button.stories.tsx
```

Choose based on your team's preference. Co-location keeps everything together; separation keeps component folders focused on production code.
