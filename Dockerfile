FROM node:23-alpine

# Installer les deps globales utiles
RUN npm install -g typescript tsx

WORKDIR /workspace

USER node