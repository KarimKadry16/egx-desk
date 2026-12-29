// Which network is this Mac in? Used only for "iPhone at home".
import { execFile } from 'node:child_process';
import { BlockList, isIPv4 } from 'node:net';
import { networkInterfaces } from 'node:os';

export interface Network {
  /** hardware address of the router: tells the own network from all others */
  router: string;
  /** address of this Mac in that network, and the size of the network */
  address: string;
  bits: number;
  /** name of this Mac in the network, without ".local" */
  name: string;
}

const run = (file: string, args: string[]) =>
  new Promise<string>((done) => execFile(file, args, { timeout: 3000 }, (e, out) => done(e ? '' : out)));

const home = new BlockList();
for (const [a, b] of [['10.0.0.0', 8] as const, ['172.16.0.0', 12] as const, ['192.168.0.0', 16] as const])
  home.addSubnet(a, b);
/** Addresses that exist only inside a private network and cannot be reached from the internet */
export const isPrivate = (x: string) => isIPv4(x) && home.check(x);

/** Is this device in the same network as the Mac? */
export function sameNetwork(net: Pick<Network, 'address' | 'bits'>, other: string) {
  if (!isIPv4(other)) return false;
  const list = new BlockList();
  list.addSubnet(net.address, net.bits);
  return list.check(other);
}

/** "0:1a:b:…" becomes "00:1a:0b:…"; anything that is not a hardware address becomes '' */
export function hardware(text: string) {
  const found = text.match(/\bat ((?:[0-9a-f]{1,2}:){5}[0-9a-f]{1,2})\b/i)?.[1];
  const address =
    found
      ?.toLowerCase()
      .split(':')
      .map((x) => x.padStart(2, '0'))
      .join(':') ?? '';
  return /^(00:){5}00$|^(ff:){5}ff$/.test(address) ? '' : address;
}

/** null: no network, or not clear which one. Then nothing is opened. */
export async function readNetwork(): Promise<Network | null> {
  if (process.platform !== 'darwin') return null;
  const [route, name] = await Promise.all([
    run('/sbin/route', ['-n', 'get', 'default']),
    run('/usr/sbin/scutil', ['--get', 'LocalHostName']),
  ]);
  const gateway = route.match(/gateway: (\S+)/)?.[1] ?? '';
  const card = route.match(/interface: (\S+)/)?.[1] ?? '';
  const own = networkInterfaces()[card]?.find((x) => x.family === 'IPv4' && x.cidr);
  if (!own || !isPrivate(own.address) || !isPrivate(gateway)) return null;
  const router = hardware(await run('/usr/sbin/arp', ['-n', gateway]));
  const plain = name.trim().toLowerCase();
  if (!router || !/^[a-z0-9-]{1,63}$/.test(plain)) return null;
  return { router, address: own.address, bits: +own.cidr!.split('/')[1]!, name: plain };
}
