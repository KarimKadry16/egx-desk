// Switches on the privacy guard before every commit and push (runs with npm install).
import { execFileSync } from 'node:child_process';
try {
  execFileSync('git', ['config', '--local', 'core.hooksPath', '.githooks']);
} catch {
  console.warn('No Git repository here, so the commit guard was not switched on.');
}
