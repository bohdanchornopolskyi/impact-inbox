import { timingSafeEqual } from "node:crypto";

/** Compares two strings in constant time. Only the length can leak. */
export function safeEqual(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
