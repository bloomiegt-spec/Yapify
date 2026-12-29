'use strict';
const path = require('path');
const fs = require('fs');

const shellDir = path.join(__dirname, 'yapper');
const pkg = JSON.parse(fs.readFileSync(path.join(shellDir, 'package.json'), 'utf8'));
try {
  require('./yapify-main').start(pkg.version);
} catch (err) {
  console.error('[Yapify] failed to start, continuing with plain Yapper shell:', err);
}
require(path.join(shellDir, pkg.main || 'main.js'));
