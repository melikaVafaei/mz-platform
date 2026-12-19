# online-api — zero-dependency adapter to public APIs (DummyJSON)
FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY server.js ./

EXPOSE 3910
ENV PORT=3910

CMD ["node", "server.js"]
