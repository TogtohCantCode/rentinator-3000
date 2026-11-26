FROM node:22-slim

WORKDIR /app

COPY package*.json ./
RUN npm ci

# Install Chromium and Linux libraries required by Playwright
RUN npx playwright install --with-deps chromium

COPY . .

# Compile the React frontend into /app/dist
RUN npm run build

# Ensure server/data is writable by Hugging Face's non-root container user
RUN mkdir -p /app/server/data && chmod -R 777 /app/server/data

ENV PORT=7860
EXPOSE 7860
CMD ["node", "server/index.js"]