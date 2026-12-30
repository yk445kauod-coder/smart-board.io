import { defineConfig } from 'vitest/config';

// Unit tests start local servers on 127.0.0.1 and fetch them. A sandbox HTTP proxy
// would otherwise intercept those calls, so local addresses always bypass it.
const localHosts = '127.0.0.1,localhost';
process.env.NO_PROXY = [process.env.NO_PROXY, localHosts].filter(Boolean).join(',');
process.env.no_proxy = [process.env.no_proxy, localHosts].filter(Boolean).join(',');

export default defineConfig({
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    reporters: ['default'],
    passWithNoTests: false,
  },
});
