import { type Logger } from "@nestjs/common";
import { type JobsOptions } from "bullmq";

const REDIS_TIMEOUT_MS = 3000;

export function getRedisUrl(): string {
  return process.env.REDIS_URL ?? "redis://localhost:6379";
}

/** Redis repeats connection errors on every retry, so each message is logged once in a row. */
export function logOnce(logger: Logger): (error: Error) => void {
  let last: string | undefined;
  return (error) => {
    const message = error.message || String(error);
    if (message !== last) {
      last = message;
      logger.error(`Queue: ${message}`);
    }
  };
}

export function withTimeout<T>(promise: Promise<T>): Promise<T> {
  let timer: NodeJS.Timeout;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(
      () => reject(new Error("Redis did not respond")),
      REDIS_TIMEOUT_MS,
    );
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// The id stops duplicates, and a finished job has to go so the sweep can add it again.
export function jobOptions(id: string): JobsOptions {
  return { jobId: id, removeOnComplete: true, removeOnFail: true };
}
