export async function releaseBackend(
  { projectRef, publicUrl, accessToken, functions },
  io,
) {
  if (
    !/^[a-z]{20}$/.test(projectRef) ||
    !accessToken?.trim() ||
    publicUrl?.replace(/\/$/, '') !== `https://${projectRef}.supabase.co`
  ) {
    throw new Error('Invalid Supabase deployment credentials or target')
  }

  if (
    !Array.isArray(functions) ||
    !functions.length ||
    functions.some(
      ({ slug, verifyJwt }) =>
        !/^[a-z0-9][a-z0-9_-]*$/.test(slug) || typeof verifyJwt !== 'boolean',
    )
  ) {
    throw new Error('Invalid Supabase function selection')
  }

  let failure

  for (const { slug, verifyJwt } of functions) {
    if (failure) {
      io.record(slug, undefined, 'skipped after an earlier failure')
      continue
    }

    let version

    try {
      const previousVersion =
        (await io.version(slug, { allowMissing: true })) ?? 0
      await io.assertCurrent()
      const bundleUnchanged = await io.deploy(slug)
      version = await io.version(slug, { verifyJwt })
      const bundleVerified =
        version > previousVersion ||
        (version === previousVersion && bundleUnchanged === true)

      if (!Number.isSafeInteger(version) || version < 1 || !bundleVerified) {
        throw new Error(`Unverified ${slug} deployment version`)
      }

      await io.smoke(slug)
      io.record(
        slug,
        version,
        version === previousVersion
          ? 'verified unchanged bundle, retain earlier deployment'
          : 'verified',
      )
    } catch (error) {
      io.record(slug, version ?? error.version, 'verification failed')
      failure = error
    }
  }

  if (failure) throw failure
}
