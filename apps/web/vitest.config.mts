import { fileURLToPath } from "node:url";
import { transformAsync } from "@babel/core";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    {
      // Compiled like the real app, because some bugs only exist in compiled components.
      name: "react-compiler",
      enforce: "pre",
      async transform(code, id) {
        if (
          !/\/apps\/web\/src\/.*\.tsx?$/.test(id) ||
          id.endsWith(".test.ts")
        ) {
          return null;
        }
        const result = await transformAsync(code, {
          filename: id,
          babelrc: false,
          configFile: false,
          sourceMaps: true,
          parserOpts: { plugins: ["typescript", "jsx"] },
          plugins: ["babel-plugin-react-compiler"],
        });
        return result && { code: result.code, map: result.map };
      },
    },
  ],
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
