FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json RELEASE_NAME RELEASE_NOTES.md ./
COPY src ./src
COPY public ./public
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/node_modules/chess.js ./node_modules/chess.js
RUN mkdir /app/profiles && chown node:node /app/profiles
USER node
CMD ["node", "dist/server/index.js"]
