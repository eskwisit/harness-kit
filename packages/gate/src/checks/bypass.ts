import { BYPASS_MARKERS, CODE_FILE } from '@eskwisit/core';
import { finding, type Check } from './types.ts';

export const bypass: Check = (input) =>
  [...input.snap.added].flatMap(([path, lines]) =>
    lines.flatMap(({ line, text }) =>
      BYPASS_MARKERS.filter((m) => m.re.test(text) && (!m.codeOnly || CODE_FILE.test(path))).map((m) =>
        finding('bypass', path, `${m.what} is not allowed`, line),
      ),
    ),
  );
