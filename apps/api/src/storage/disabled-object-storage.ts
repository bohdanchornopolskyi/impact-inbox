import { ServiceUnavailableException } from "@nestjs/common";
import type { ListedObject, ObjectStorage } from "src/storage/object-storage";

export class DisabledObjectStorage implements ObjectStorage {
  putObject(): Promise<never> {
    return this.refuse();
  }

  deleteObject(): Promise<never> {
    return this.refuse();
  }

  listObjects(): Promise<ListedObject[]> {
    return Promise.resolve([]);
  }

  private refuse(): Promise<never> {
    return Promise.reject(
      new ServiceUnavailableException(
        "Object storage is not configured. Set OBJECT_STORAGE_DRIVER=s3 (or r2) and credentials.",
      ),
    );
  }
}
