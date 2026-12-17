import { basename, dirname } from 'node:path';

const ALLOWED = new Set(['name', 'description', 'license', 'compatibility', 'metadata', 'allowed-tools']);
const MAX_BODY_LINES = 500;

type Field = { value: string; empty: boolean };

const unquote = (s: string) => s.trim().replace(/^(["'])(.*)\1$/, '$2');

function parseFields(block: string[]): Map<string, Field> | null {
  const fields = new Map<string, Field>();
  let key = '';
  for (const line of block) {
    const kv = /^([A-Za-z0-9_-]+):[ \t]*(.*)$/.exec(line);
    if (kv) {
      key = kv[1]!;
      const inline = kv[2]!.replace(/^[>|][+-]?$/, '').trim();
      fields.set(key, { value: unquote(inline), empty: inline === '' });
    } else if (/^[ \t]+\S/.test(line) && key) {
      const field = fields.get(key)!;
      fields.set(key, { value: `${field.value} ${line.trim()}`.trim(), empty: false });
    } else if (line.trim() !== '' && !line.startsWith('#')) return null;
  }
  return fields;
}

function nameProblems(file: string, name: string): string[] {
  const at = `${file}: name`;
  const folder = basename(dirname(file));
  const checks: [boolean, string][] = [
    [name.length > 64, `${at} has ${name.length} chars; use 64 or fewer`],
    [/[^a-z0-9-]/.test(name), `${at} "${name}" has characters outside a-z, 0-9 and hyphen; use lowercase letters, digits and hyphens`],
    [/^-|-$/.test(name), `${at} "${name}" starts or ends with a hyphen; remove it`],
    [name.includes('--'), `${at} "${name}" has two hyphens in a row; use one`],
    [name !== folder, `${at} "${name}" differs from the folder "${folder}"; rename one to match the other`],
  ];
  return checks.filter(([bad]) => bad).map(([, message]) => message);
}

function fieldProblems(file: string, fields: Map<string, Field>): string[] {
  const out = [...fields.keys()].filter((k) => !ALLOWED.has(k)).map((k) => `${file}: unknown field ${k}; move it under metadata`);
  const name = fields.get('name');
  if (!name || name.value === '') out.push(`${file}: name is required; add name: <folder name>`);
  else out.push(...nameProblems(file, name.value));
  const description = fields.get('description');
  if (!description || description.value === '') out.push(`${file}: description is required; add a non-empty description`);
  else if (description.value.length > 1024) out.push(`${file}: description has ${description.value.length} chars; use 1024 or fewer`);
  const compat = fields.get('compatibility');
  if (compat && compat.value.length > 500) out.push(`${file}: compatibility has ${compat.value.length} chars; use 500 or fewer`);
  return out;
}

/**
 * Checks the text of a SKILL.md against the Agent Skills spec. Pure: no file access.
 * @param file - The path of the SKILL.md, relative to the repo root. Its parent folder must equal the name.
 * @param text - The text of the SKILL.md.
 * @returns One message per violation, each with the file and the fix. Empty if the file is valid.
 */
export function specProblems(file: string, text: string): string[] {
  const lines = text.split(/\r?\n/);
  if (lines[0]?.trimEnd() !== '---') return [`${file}: the file must start with a --- front matter line; add front matter with name and description`];
  const end = lines.findIndex((l, i) => i > 0 && l.trimEnd() === '---');
  if (end < 0) return [`${file}: the front matter has no closing --- line; add it`];
  const fields = parseFields(lines.slice(1, end));
  if (!fields) return [`${file}: the front matter must be key: value pairs; fix the lines that are not`];
  const body = lines.slice(end + 1);
  const long = body.length > MAX_BODY_LINES ? [`${file}: warning: the body has ${body.length} lines; move detail to references/ to keep it under ${MAX_BODY_LINES}`] : [];
  return [...fieldProblems(file, fields), ...long];
}
