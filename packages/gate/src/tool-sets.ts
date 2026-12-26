/** The tools that write files. */
export const WRITE_TOOLS = new Set(['Edit', 'Write', 'MultiEdit', 'NotebookEdit']);

/** The tools that change files or run commands. */
export const CHANGE_TOOLS = new Set(['Bash', ...WRITE_TOOLS]);

/** The tools that read or write files. */
export const READ_TOOLS = new Set(['Read', ...WRITE_TOOLS]);

/** The tools that search files. */
export const SEARCH_TOOLS = new Set(['Grep', 'Glob']);
