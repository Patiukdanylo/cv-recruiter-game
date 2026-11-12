import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseCardFile, type CardFile } from '@cv/shared';

const defaultPath = fileURLToPath(new URL('../../../docs/content/cards.json', import.meta.url));

/** Loads and validates the question bank. Throws (and so stops the server) if it is invalid. */
export function loadContent(path = process.env.CARDS_PATH ?? defaultPath): CardFile {
  return parseCardFile(JSON.parse(readFileSync(path, 'utf8')));
}
