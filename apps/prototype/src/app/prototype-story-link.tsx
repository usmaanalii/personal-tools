export function PrototypeStoryLink({ path }: { path: string }) {
  const prototypeBaseUrl: string = import.meta.env.STORYBOOK_PROTOTYPE_BASE_URL

  return (
    <a
      className="font-ui-body text-ui-foreground underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ui-focus"
      href={prototypeBaseUrl + path}
      target="_blank"
      rel="noreferrer"
    >
      Open prototype (new tab)
    </a>
  )
}
