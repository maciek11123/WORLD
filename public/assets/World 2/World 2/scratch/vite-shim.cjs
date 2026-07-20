const path = require('path');
const url = require('url');
const fs = require('fs');

globalThis.crypto = require('crypto').webcrypto;

const crypto = require('crypto');
if (crypto.webcrypto && !crypto.getRandomValues) {
  crypto.getRandomValues = crypto.webcrypto.getRandomValues.bind(crypto.webcrypto);
}

let dir = process.cwd();
let vitePath = '';
while (true) {
  const potentialPath = path.join(dir, 'node_modules/vite/bin/vite.js');
  if (fs.existsSync(potentialPath)) {
    vitePath = potentialPath;
    break;
  }
  const parent = path.dirname(dir);
  if (parent === dir) {
    break;
  }
  dir = parent;
}

if (!vitePath) {
  console.error("Could not find vite executable in node_modules!");
  process.exit(1);
}

import(url.pathToFileURL(vitePath).href);
