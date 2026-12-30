FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package.json package-lock.json ./
RUN --mount=type=secret,id=ca NODE_EXTRA_CA_CERTS=/run/secrets/ca npm ci --omit=dev --ignore-scripts --no-audit --fetch-retries=0 && mkdir /app/data && chown node:node /app/data
COPY src ./src
USER node
ENV PORT=8080
EXPOSE 8080
CMD ["node","src/exotel.js"]
