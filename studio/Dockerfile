FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY api ./api
COPY --from=build /app/client/dist ./client/dist
EXPOSE 8787
CMD ["node", "api/server.js"]
