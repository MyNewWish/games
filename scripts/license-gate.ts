/**
 * License gate for porting a game (see `.claude/skills/port-game`).
 *
 *   node scripts/license-gate.ts <path-to-cloned-source>
 *
 * Prints the verdict and exits 0 (proceed), 2 (stop and ask the maintainer)
 * or 3 (refuse: no license). Reads LICENSE*, LICENCE*, COPYING* and the
 * `license` field of package.json at the top of the source.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export type Verdict = 'proceed' | 'ask' | 'refuse';

export interface GateResult {
  readonly verdict: Verdict;
  /** A permissive license name, `GPL`, `unknown` or `none`. */
  readonly license: string;
}

export interface LicenseSources {
  readonly licenseFiles: readonly { name: string; text: string }[];
  /** The `license` field of the source's package.json, if any. */
  readonly packageLicense?: string;
}

/** Permissive licenses, checked in order against the start of each text. */
const permissive: readonly { name: string; pattern: RegExp }[] = [
  {
    name: 'MIT',
    pattern:
      /\bMIT License\b|^MIT\b|Permission is hereby granted, free of charge/im,
  },
  {
    name: 'Apache-2.0',
    pattern: /Apache License,?\s+Version 2\.0|^Apache-2\.0$/im,
  },
  {
    name: 'BSD',
    pattern:
      /\bBSD[- ](?:\d-Clause|License)|^BSD-\d-Clause$|Redistribution and use in source and binary forms/im,
  },
  {
    name: 'zlib',
    pattern: /^zlib$|freely, subject to the following restrictions/im,
  },
  {
    name: 'ISC',
    pattern:
      /\bISC License\b|^ISC$|Permission to use, copy, modify, and\/or distribute/im,
  },
  {
    name: 'Unlicense',
    pattern: /This is free and unencumbered software|^Unlicense$/im,
  },
  { name: '0BSD', pattern: /^0BSD$/im },
];

const gplFamily =
  /GNU (?:AFFERO |LESSER |LIBRARY )?GENERAL PUBLIC LICENSE|\b[AL]?GPL\b|\b[AL]?GPL-\d/i;

function classify(text: string): string {
  if (gplFamily.test(text)) return 'GPL';
  return (
    permissive.find(({ pattern }) => pattern.test(text.trim()))?.name ??
    'unknown'
  );
}

/**
 * Decides whether a game may be ported. Any GPL-family text means ask (the
 * game's folder would become GPL); text we don't recognise means ask; no
 * license at all means refuse.
 */
export function licenseGate(sources: LicenseSources): GateResult {
  const texts = sources.licenseFiles.map((file) => file.text);
  if (sources.packageLicense) texts.push(sources.packageLicense);
  if (texts.length === 0) return { verdict: 'refuse', license: 'none' };

  const found = texts.map(classify);
  if (found.includes('GPL')) return { verdict: 'ask', license: 'GPL' };
  if (found.includes('unknown')) return { verdict: 'ask', license: 'unknown' };
  const first = found[0] ?? 'unknown';
  return found.every((name) => name === first)
    ? { verdict: 'proceed', license: first }
    : { verdict: 'ask', license: 'unknown' };
}

/** Reads the license files and package.json license at the top of `dir`. */
export function readLicenseSources(dir: string): LicenseSources {
  const licenseFiles = readdirSync(dir, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        /^(?:licen[sc]e|copying)(?:[.-].*)?$/i.test(entry.name),
    )
    .map((entry) => ({
      name: entry.name,
      text: readFileSync(join(dir, entry.name), 'utf8'),
    }));
  const packageJson = join(dir, 'package.json');
  if (!existsSync(packageJson)) return { licenseFiles };
  try {
    const parsed: unknown = JSON.parse(readFileSync(packageJson, 'utf8'));
    const license =
      typeof parsed === 'object' && parsed !== null && 'license' in parsed
        ? parsed.license
        : undefined;
    return typeof license === 'string' && license.trim() !== ''
      ? { licenseFiles, packageLicense: license }
      : { licenseFiles };
  } catch {
    return { licenseFiles };
  }
}

const exitCodes: Record<Verdict, number> = { proceed: 0, ask: 2, refuse: 3 };

const advice: Record<Verdict, string> = {
  proceed: 'Permissive license: the port may proceed.',
  ask: 'Stop and ask the maintainer before porting (GPL, unclear or mixed license).',
  refuse: 'No license found: refuse to port this game.',
};

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const dir = process.argv[2];
  if (!dir) {
    console.error('Usage: node scripts/license-gate.ts <path-to-source>');
    process.exit(1);
  }
  const sources = readLicenseSources(dir);
  const result = licenseGate(sources);
  const files = sources.licenseFiles.map((file) => file.name).join(', ');
  console.log(`License files: ${files || '(none)'}`);
  if (sources.packageLicense) {
    console.log(`package.json license: ${sources.packageLicense}`);
  }
  console.log(`License: ${result.license}`);
  console.log(
    `Verdict: ${result.verdict.toUpperCase()}. ${advice[result.verdict]}`,
  );
  process.exit(exitCodes[result.verdict]);
}
