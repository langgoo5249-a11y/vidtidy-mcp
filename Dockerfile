FROM node:20-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY src ./src
ENV VIDTIDY_MOCK=1
CMD ["node", "src/index.js", "--stdio"]
