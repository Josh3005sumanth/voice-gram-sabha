# Voice Gram Sabha — zero npm dependencies, so the build needs no network
# and no native compilers. The copied app is 23 MB (mostly prompt audio).
# node:20-alpine itself is larger than the old "~50 MB" note; this image was
# not rebuilt in CI here (the Docker socket was not available). Expect a
# built image well above 50 MB.
FROM node:20-alpine

ENV NODE_ENV=production \
    PORT=3000 \
    DATA_DIR=/app/data

WORKDIR /app
COPY package.json ./
COPY server.js ./
COPY src ./src
COPY shared ./shared
COPY public ./public

RUN mkdir -p /app/data/audio && chown -R node:node /app
USER node

EXPOSE 3000
# node:20-alpine has no wget. Node 20 can fetch the health route itself.
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
