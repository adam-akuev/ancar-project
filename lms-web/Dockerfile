FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
# npm ci падает: lock-файл, созданный на Windows, не содержит Linux-only optional-пакетов (@emnapi/*).
# npm install учитывает lock и доставляет недостающее для платформы контейнера.
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
