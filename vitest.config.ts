import { defineConfig } from "vitest/config";

export default defineConfig({
	test: {
		globals: false, // @effect/vitest doesn't need globals
		include: ["src/**/*.test.ts"],
	},
});
