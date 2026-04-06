FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache vips-dev fft-dev build-base

COPY package*.json ./

RUN npm ci --only=production

COPY . .

RUN mkdir -p uploads/avatars uploads/files uploads/audio uploads/videos

EXPOSE 5001

ENV NODE_ENV=production \
    PORT=5001

CMD ["node", "server.js"]