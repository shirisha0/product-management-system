FROM node:20-alpine

ENV NODE_ENV=production
WORKDIR /app

# No package-lock.json ships with the project, so `npm ci` would fail; use install.
COPY package*.json ./
RUN npm install --omit=dev && npm cache clean --force

COPY src ./src
COPY docs ./docs
COPY tests ./tests

RUN mkdir -p /app/uploads && chown -R node:node /app

USER node

EXPOSE 5000

HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "src/server.js"]
