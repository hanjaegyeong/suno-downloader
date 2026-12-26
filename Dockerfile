# ── Build stage ──
FROM node:20-alpine AS build
WORKDIR /app
COPY package*.json ./
# wrangler's binaries do not run on Alpine and the site build does not need them
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

# ── Production stage ──
FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY server.js redirects.cjs ./
COPY --from=build /app/dist ./dist
ENV NODE_ENV=production
EXPOSE 8080
CMD ["node", "server.js"]
