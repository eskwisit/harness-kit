import { jj } from '@eskwisit/core';

const frozenRevset = (description: string): string => `description(exact:"${description}\\n")`;

/**
 * Moves each local bookmark that points at a frozen copy to the nearest user change below it.
 * @param root The main checkout.
 * @param description The description of a frozen copy.
 */
export function rescueBookmarks(root: string, description: string): void {
  const frozen = frozenRevset(description);
  const names = jj(root, ['bookmark', 'list', '-r', frozen, '-T', 'if(!remote, name ++ "\\n")']).split('\n').filter(Boolean);
  for (const name of new Set(names)) {
    const quoted = `bookmarks(exact:"${name}")`;
    jj(root, ['bookmark', 'set', name, '-r', `heads(::${quoted} & ~${frozen})`, '--allow-backwards']);
  }
}
