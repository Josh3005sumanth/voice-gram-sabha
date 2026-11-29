# Voice Gram Sabha — zero npm dependencies, so the build needs no network
# and no native compilers. Image is ~50 MB on alpine.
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
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "server.js"]
