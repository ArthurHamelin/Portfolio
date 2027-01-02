# The site's image (issue 47, decision 32): the Nitro node-server output, public pages prerendered at build.
# Build stage: the whole toolchain, thrown away. Run stage: the official Node image, Alpine variant (the smallest the
# Node project maintains), with only .output, as the unprivileged `node` user. Run it with --read-only: the server
# writes nothing but in /tmp (a tmpfs).
# Same pnpm as mise.toml; Node no longer ships corepack.
ARG PNPM_VERSION=12.30.1

# Both stages name the image by its digest, since a tag can be moved to other content; Dependabot proposes the next one.
FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /app
ARG PNPM_VERSION
# Optional secret `ca`: an extra root certificate for builds behind a TLS-inspecting proxy. Never stored in a layer.
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=/run/secrets/ca npm install -g pnpm@${PNPM_VERSION}
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml* .npmrc* ./
RUN --mount=type=secret,id=ca,required=false NODE_EXTRA_CA_CERTS=/run/secrets/ca pnpm install --frozen-lockfile
# `.cv/` comes with it: the CVs that the workflow printed before this build (Spec 23). No browser is installed here.
COPY . .
# Preview images (CI) build with ALLOW_PLACEHOLDERS=true; the release workflow builds without it (strict guard).
ARG ALLOW_PLACEHOLDERS=false
ARG UMAMI_WEBSITE_ID=
# Staging previews build with SITE_INDEXABLE=false: pages are prerendered, so noindex must be set at build.
ARG SITE_INDEXABLE=true
RUN ALLOW_PLACEHOLDERS=${ALLOW_PLACEHOLDERS} UMAMI_WEBSITE_ID=${UMAMI_WEBSITE_ID} NUXT_SITE_INDEXABLE=${SITE_INDEXABLE} pnpm build

FROM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS run
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
# The fixes of Alpine that the image of Node does not have yet: the workflows never take this stage from their cache.
# The server needs node alone: npm and its own dependencies would only be something more to attack and to update.
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /app
COPY --from=build --chown=root:root /app/.output ./.output
USER node
EXPOSE 3000
# For Docker alone: Scaleway ignores it and has its own probes, on the same address (infra/modules/site).
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:3000/api/health || exit 1
CMD ["node", ".output/server/index.mjs"]
