# One image for the game: the Node server serves the API, the sockets and the built web app.
# The teacher password comes from the environment at runtime, never from the image.
FROM node:22-slim
WORKDIR /app
RUN corepack enable

# Dependencies first, so code changes reuse the cached install layer.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN pnpm install --frozen-lockfile

COPY . .
RUN pnpm build

ENV NODE_ENV=production PORT=3001
EXPOSE 3001
WORKDIR /app/apps/server
CMD ["node", "dist/index.js"]
