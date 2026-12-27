import { execFileSync } from 'node:child_process'
import { posix } from 'node:path'

export async function readFunctionInventory(revision, io) {
  const [toml, files] = await Promise.all([
    io.readAt(revision, 'supabase/config.toml'),
    io.filesAt(revision),
  ])
  const { functions = {}, ...settings } = JSON.parse(
    execFileSync(
      'python3',
      [
        '-c',
        'import json, sys, tomllib; print(json.dumps(tomllib.loads(sys.stdin.read()), default=str))',
      ],
      { input: toml, encoding: 'utf8' },
    ),
  )
  const enabled = Object.entries(functions).filter(
    ([, config]) => config.enabled !== false,
  )
  const targets = enabled
    .map(([slug, config]) => ({
      slug,
      config,
      entrypoint: posix.join(
        'supabase',
        config.entrypoint ?? `functions/${slug}/index.ts`,
      ),
    }))
    .filter(({ entrypoint }) => files.includes(entrypoint))
    .sort((a, b) => a.slug.localeCompare(b.slug))

  return {
    targets,
    settings,
    files,
    configured: Object.keys(functions),
    enabled: enabled.map(([slug]) => slug),
  }
}

export function isFunctionInput(path, { slug, config, entrypoint }) {
  const importMap =
    config.import_map && posix.join('supabase', config.import_map)
  return (
    path.startsWith(`supabase/functions/${slug}/`) ||
    path.startsWith(`${posix.dirname(entrypoint)}/`) ||
    (importMap &&
      (path === importMap ||
        path === posix.join(posix.dirname(importMap), 'deno.lock')))
  )
}

export function isBundledAsset(path, { config }) {
  return config.static_files?.some((pattern) =>
    posix.matchesGlob(path, posix.join('supabase', pattern)),
  )
}
