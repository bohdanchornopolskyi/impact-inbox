import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: [
      {
        find: "@",
        replacement: fileURLToPath(new URL("./src", import.meta.url)),
      },
      // The CommonJS shim would load the second React copy that @repo/ui pins.
      { find: /^use-sync-external-store\/shim$/, replacement: "react" },
    ],
    dedupe: ["react", "react-dom", "lucide-react"],
  },
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
    // Dedupe only reaches inlined packages.
    server: { deps: { inline: [/@base-ui/, /@floating-ui/] } },
  },
});
