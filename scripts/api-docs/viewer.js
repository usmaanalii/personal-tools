globalThis.Scalar.createApiReference('#docs', {
  url: './openapi.json',
  documentDownloadType: 'direct',
  hideTestRequestButton: true,
  hideClientButton: true,
  hideOpenInAiLinks: true,
  showDeveloperTools: 'never',
  agent: { disabled: true },
  telemetry: false,
  // Scalar's attribution URL adds tracking parameters. Its license ships with the bundle.
  customCss:
    '.darklight-reference a[href^="https://scalar.com/?utm_source=powered-by"] { display: none; }',
})
