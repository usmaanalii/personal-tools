export function readTranslationText(markup: string) {
  // Provider translations contain untrusted HTML and footnotes.
  const document = new DOMParser().parseFromString(markup, 'text/html')
  document.querySelectorAll('script, style, sup, img').forEach((node) => {
    node.remove()
  })

  return document.body.textContent?.trim() ?? ''
}
