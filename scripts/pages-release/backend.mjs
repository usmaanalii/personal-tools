export async function releaseBackend(
  { projectRef, publicUrl, accessToken },
  io,
) {
  if (
    !/^[a-z]{20}$/.test(projectRef) ||
    !accessToken?.trim() ||
    publicUrl?.replace(/\/$/, '') !== `https://${projectRef}.supabase.co`
  ) {
    throw new Error('Invalid Supabase deployment credentials or target')
  }

  const slug = 'quran-reader'
  const previousVersion = (await io.version(slug)) ?? 0
  await io.assertCurrent()
  const bundleUnchanged = await io.deploy(slug)
  const version = await io.version(slug, { requirePublic: true })
  const bundleVerified =
    version > previousVersion ||
    (version === previousVersion && bundleUnchanged === true)

  if (!Number.isSafeInteger(version) || !bundleVerified) {
    throw new Error(`Unverified ${slug} deployment version`)
  }

  io.record(slug, version)
  await io.smoke()
}
