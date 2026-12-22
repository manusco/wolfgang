import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        include: ['dev-scripts/firestore.emulator.test.ts'],
        environment: 'node',
        testTimeout: 120000,
        hookTimeout: 15000,
    },
});
