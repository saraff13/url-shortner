import { customAlphabet } from "nanoid";

const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";

export const createShortCode = customAlphabet(alphabet, 7);

export const RESERVED_ALIASES = new Set(["api", "health", "assets"]);

const ALIAS_PATTERN = /^[A-Za-z0-9_-]{3,16}$/;

export function isValidAlias(alias: string): boolean {
  return ALIAS_PATTERN.test(alias) && !RESERVED_ALIASES.has(alias.toLowerCase());
}
