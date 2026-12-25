import { Module } from "@nestjs/common";
import { WorkspacesModule } from "src/workspaces/workspaces.module";
import { AssetReferencesService } from "src/storage/asset-references.service";
import { AssetsController } from "src/storage/assets.controller";
import { AssetsService } from "src/storage/assets.service";
import { createObjectStorageFromEnv } from "src/storage/create-object-storage";
import { OBJECT_STORAGE_TOKEN } from "src/storage/object-storage";

@Module({
  imports: [WorkspacesModule],
  controllers: [AssetsController],
  providers: [
    {
      provide: OBJECT_STORAGE_TOKEN,
      useFactory: createObjectStorageFromEnv,
    },
    AssetsService,
    AssetReferencesService,
  ],
})
export class StorageModule {}
