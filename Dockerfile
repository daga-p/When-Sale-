# The server: runs the sourcing engine on a schedule and serves the country
# feeds to the app. The iPhone app itself is not part of this image.
#
# It needs a volume for its state. On Railway, attach one to the service (any
# mount path, for example /data) and the server finds it by itself. Elsewhere,
# set WHENSALE_DATA_DIR to a folder that survives restarts.
FROM node:22-slim

WORKDIR /srv
ENV NODE_ENV=production

# Install only what the engine needs. The app's package file is copied because
# the lock file names it, but none of the app's dependencies are installed.
COPY package.json package-lock.json ./
COPY app/package.json app/package.json
COPY packages/core/package.json packages/core/package.json
COPY packages/sourcing/package.json packages/sourcing/package.json
RUN npm ci --omit=dev --workspace @whensale/core --workspace @whensale/sourcing \
  && npm cache clean --force

COPY packages/core packages/core
COPY packages/sourcing packages/sourcing

# Where the newsletter inbox lives. Its user name and password are secrets and
# are set on the host, never here.
ENV WHENSALE_IMAP_HOST=imap.mail.me.com \
    WHENSALE_IMAP_FOLDER=Newsletters

# A mounted volume belongs to root, so the server runs as root inside its
# container. It serves five read-only files and takes no input.
EXPOSE 8080
CMD ["node", "--import", "tsx", "packages/sourcing/src/serve.ts"]
