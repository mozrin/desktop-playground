FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts
COPY tsconfig.json ./
COPY src ./src
RUN ./node_modules/.bin/tsc

FROM mcr.microsoft.com/playwright:v1.65.2-noble
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules/playwright-core ./node_modules/playwright-core
COPY --from=build /app/dist/server/browser ./dist/server/browser
RUN mkdir /run/browser && chown pwuser:pwuser /run/browser
USER pwuser
CMD ["node", "dist/server/browser/worker.js"]
