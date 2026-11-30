import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './db.js';

let v = '0.0.0';
try { v = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; } catch {}
export const APP_VERSION = v;
