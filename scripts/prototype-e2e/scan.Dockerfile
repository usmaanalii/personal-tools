FROM mcr.microsoft.com/playwright:v1.66.1-noble@sha256:6e51ecafc37cbc4a35e851b5610767561f89e7f0de7d2e91032b74a24f854199

RUN apt-get update && apt-get install -y --no-install-recommends fonts-dejavu-core python3 unzip \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /home/pwuser
COPY dependencies/package.json ./
RUN npm install --global --ignore-scripts "$(node -p 'require("./package.json").packageManager')"
USER pwuser
COPY --chown=pwuser:pwuser dependencies/ ./
RUN pnpm install --filter prototype... --ignore-scripts --frozen-lockfile

# This non-root browser only visits the isolated preview with networking disabled.
RUN cd apps/prototype && browser=$(node -p 'require("@playwright/test").chromium.executablePath()') \
    && test -x "$browser" \
    && launcher="/home/pwuser/browsers/${browser#/ms-playwright/}" \
    && mkdir -p "$(dirname "$launcher")" \
    && printf '#!/bin/sh\nexec "%s" --no-sandbox "$@"\n' "$browser" > "$launcher" \
    && chmod 755 "$launcher"
ENV PLAYWRIGHT_BROWSERS_PATH=/home/pwuser/browsers
COPY --chown=pwuser:pwuser playwright.linux-design.config.ts apps/prototype/

CMD ["sh", "-ec", "tar -xf - && pnpm scan:design --config playwright.linux-design.config.ts"]
