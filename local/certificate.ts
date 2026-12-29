// The certificate for "iPhone at home". It can prove one local address and nothing else:
// - the key that signs exists only inside makeCertificate, is never written to a file and is gone afterwards,
//   so nobody, not even this program, can ever sign a second certificate with it
// - the certificate itself says that it is only valid for this one name (name constraints) and for no IP address
import { createHash, generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';

const DAYS = 800; // iPhones accept at most 825

/** One element of the format X.509 uses (DER) */
function der(tag: number, ...parts: Uint8Array[]): Buffer {
  const body = Buffer.concat(parts);
  const n = body.length;
  const size = n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  return Buffer.concat([Buffer.from([tag, ...size]), body]);
}
const seq = (...x: Uint8Array[]) => der(0x30, ...x);
const octets = (x: Uint8Array) => der(0x04, x);
const bits = (x: Uint8Array, unused = 0) => der(0x03, Buffer.from([unused]), x);
const yes = der(0x01, Buffer.from([255]));
const number = (x: Uint8Array) => der(0x02, x);
function oid(text: string) {
  const [a, b, ...rest] = text.split('.').map(Number) as [number, number, ...number[]];
  const out = [a * 40 + b];
  for (const n of rest) {
    const part = [n & 127];
    for (let x = n >> 7; x; x >>= 7) part.unshift((x & 127) | 128);
    out.push(...part);
  }
  return der(0x06, Buffer.from(out));
}
// Two digits for the year: the standard asks for it until 2049, and strict programs refuse anything else
const time = (d: Date) =>
  der(
    0x17,
    Buffer.from(
      d
        .toISOString()
        .replace(/[-:T]|\.\d+/g, '')
        .slice(2),
    ),
  );
const name = (text: string) => seq(der(0x31, seq(oid('2.5.4.3'), der(0x0c, Buffer.from(text)))));
const extension = (id: string, value: Uint8Array, critical = false) =>
  seq(oid(id), ...(critical ? [yes] : []), octets(value));
const publicKey = (k: KeyObject) => k.export({ type: 'spki', format: 'der' });
const keyId = (k: KeyObject) => createHash('sha1').update(publicKey(k)).digest();
const pem = (x: Buffer) =>
  `-----BEGIN CERTIFICATE-----\n${x
    .toString('base64')
    .match(/.{1,64}/g)!
    .join('\n')}\n-----END CERTIFICATE-----\n`;

const ONLY_WEBSITE = extension('2.5.29.37', seq(oid('1.3.6.1.5.5.7.3.1')));
const ECDSA_SHA256 = seq(oid('1.2.840.10045.4.3.2'));

function certificate(
  subject: string,
  key: KeyObject,
  issuer: string,
  signer: KeyObject,
  dates: Buffer,
  more: Buffer[],
) {
  const serial = randomBytes(16);
  serial[0] = (serial[0]! & 0x7f) | 0x40;
  const content = seq(
    der(0xa0, number(Buffer.from([2]))),
    ...[number(serial), ECDSA_SHA256, name(issuer), dates, name(subject), publicKey(key)],
    der(0xa3, seq(...more)),
  );
  return seq(content, ECDSA_SHA256, bits(sign('sha256', content, signer)));
}

export interface Certificate {
  /** for the iPhone: no secret inside */
  root: Buffer;
  /** for the program */
  cert: string;
  key: string;
  until: string;
}

export function makeCertificate(host: string, now: Date): Certificate {
  const signer = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const server = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const until = new Date(now.getTime() + DAYS * 864e5);
  const dates = seq(time(new Date(now.getTime() - 864e5)), time(until));
  const issuer = 'EGX Desk, only for ' + host;
  const dns = der(0x82, Buffer.from(host));
  const noAddress = [8, 32].map((n) => seq(der(0x87, Buffer.alloc(n))));
  const root = certificate(issuer, signer.publicKey, issuer, signer.privateKey, dates, [
    extension('2.5.29.19', seq(yes, number(Buffer.from([0]))), true), // may sign one level only
    extension('2.5.29.15', bits(Buffer.from([0x04]), 2), true), // only for signing certificates
    extension('2.5.29.30', seq(der(0xa0, seq(dns)), der(0xa1, ...noAddress)), true), // only this name, no IP address
    ONLY_WEBSITE,
    extension('2.5.29.14', octets(keyId(signer.publicKey))),
  ]);
  const cert = certificate(host, server.publicKey, issuer, signer.privateKey, dates, [
    extension('2.5.29.19', seq(), true), // may sign nothing
    extension('2.5.29.15', bits(Buffer.from([0x80]), 7), true),
    extension('2.5.29.17', seq(dns)),
    ONLY_WEBSITE,
    extension('2.5.29.14', octets(keyId(server.publicKey))),
    extension('2.5.29.35', seq(der(0x80, keyId(signer.publicKey)))),
  ]);
  return {
    ...{ root, cert: pem(cert), until: until.toISOString() },
    key: server.privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
  };
}
