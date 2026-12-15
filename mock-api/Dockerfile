# image برای mock-api — فقط node، سبک برای اجرای محلی
FROM node:22-alpine

# کاری که mock نیاز دارد
WORKDIR /app

COPY package.json ./
# npm ci نیاز به package-lock دارد؛ با سناریوی خیلی ساده npm install می‌زنیم
RUN npm install

COPY . .

EXPOSE 3000

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "server.js"]
