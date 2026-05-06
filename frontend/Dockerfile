FROM node:20-slim

WORKDIR /app

# Copy only package.json first to ignore lockfile platform mismatches
COPY package.json ./
RUN npm install

COPY . .

# Next.js telemetry disable
ENV NEXT_TELEMETRY_DISABLED 1

CMD ["npm", "run", "dev"]
