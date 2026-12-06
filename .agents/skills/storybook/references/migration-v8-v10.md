# Migration from v8 to v10

Read when migrating a project from Storybook v8 to v10 or troubleshooting v8-to-v10 migration issues.

## Key Breaking Changes

1. **Manager API package removed** - Import from `storybook/manager-api` instead
2. **Blocks package removed** - Use framework-specific blocks or plain MDX
3. **Test utilities consolidated** - Import from `storybook/test`
4. **Configuration split clearer** - UI config strictly in manager.ts

## Migration Checklist

- [ ] Move UI configuration from preview.ts to manager.ts
- [ ] Update import paths from `@storybook/*` to `storybook/*`
- [ ] Remove any `@storybook/blocks` imports from MDX files
- [ ] Update test imports to `storybook/test`
- [ ] Ensure `collapsedRoots` uses lowercase category names
- [ ] Add `showRoots: true` if using `collapsedRoots`

## Common Migration Errors

**Error:** `Failed to resolve import "@storybook/blocks"`
**Fix:** Remove the import. Plain MDX works without Meta tags in v10.

**Error:** `peer storybook@"^8.x" from @storybook/manager-api`
**Fix:** Don't install manager-api separately. Import from `storybook/manager-api`.

**Error:** Sidebar categories not collapsing
**Fix:** Check that root IDs are lowercase and `showRoots: true` is set.
