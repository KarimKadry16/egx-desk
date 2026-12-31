// Starts EGX Desk when the owner signs in to the computer. Off until it is switched on.
// It puts one small file into the folder that the system looks at, and takes only this file away again.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { LoginStatus } from './types.ts';

const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Mac: the same as a double-click on "EGX Desk.command", so the small window appears as usual */
export const macFile = (command: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>local.egx-desk.start</string>
  <key>ProgramArguments</key>
  <array>
    <string>/usr/bin/open</string>
    <string>-a</string>
    <string>Terminal</string>
    <string>${xml(command)}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
</dict>
</plist>
`;
/** Windows: 65001 is needed for folder names with other letters, and % has a meaning of its own */
export const windowsFile = (command: string) =>
  ['@echo off', 'chcp 65001 >nul', `start "EGX Desk" /min "${command.replace(/%/g, '%%')}"`, ''].join('\r\n');

export class Login {
  private file: string;
  private text: string;
  /** file: where the system looks; text: what belongs into it. Without them it is not possible. */
  constructor(file = '', text = '') {
    this.file = file;
    this.text = text;
  }
  status(): LoginStatus {
    if (!this.file) return { possible: false, on: false };
    const on = existsSync(this.file);
    // After the program folder was moved or a new version was unpacked elsewhere
    const other = on && readFileSync(this.file, 'utf8') !== this.text;
    return { possible: true, on, ...(other ? { other } : {}) };
  }
  set(on: boolean) {
    if (!this.file) return 'This is not possible on this computer.';
    if (on) {
      mkdirSync(dirname(this.file), { recursive: true });
      writeFileSync(this.file, this.text);
      return 'Switched on. From the next sign-in on, EGX Desk starts by itself.';
    }
    rmSync(this.file, { force: true });
    return 'Switched off. You start EGX Desk yourself again.';
  }
}

const at = (path: string) => fileURLToPath(new URL(path, import.meta.url));
export function loginHere() {
  if (process.platform === 'darwin')
    return new Login(
      join(homedir(), 'Library', 'LaunchAgents', 'local.egx-desk.start.plist'),
      macFile(at('../EGX Desk.command')),
    );
  if (process.platform === 'win32' && process.env.APPDATA) {
    const start = join(process.env.APPDATA, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup');
    // In the copy for another person the start file is outside the folder "program"
    const command = [at('../../EGX Desk.cmd'), at('../EGX Desk.cmd')].find((x) => existsSync(x));
    if (command) return new Login(join(start, 'EGX Desk.cmd'), windowsFile(command));
  }
  return new Login();
}
