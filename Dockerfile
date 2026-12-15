FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --production=false

COPY . .
RUN npm run build

EXPOSE 3003

ENV NODE_ENV=production

CMD ["npm", "run", "start"]
