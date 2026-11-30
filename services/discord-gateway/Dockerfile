FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY bot.mjs ./bot.mjs
USER node
CMD ["node", "bot.mjs"]
