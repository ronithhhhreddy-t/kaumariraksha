FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/ui-tokens/package.json packages/ui-tokens/
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY apps/mobile/package.json apps/mobile/
RUN npm ci --ignore-scripts
COPY . .
ENV MOTHER_API_HOST=0.0.0.0
ENV MOTHER_API_PORT=54321
EXPOSE 54321 5173
CMD ["node", "--experimental-strip-types", "server/supabase/tests/local/dev-api.ts"]
