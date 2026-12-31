/** Runs the app's own code against the real mock backend. Needs WHISTLE_SERVER_DIR. */
module.exports = {
  preset: 'jest-expo',
  testEnvironment: 'node',
  testMatch: ['<rootDir>/test/contract/**/*.test.ts'],
  testTimeout: 60_000,
  maxWorkers: 1,
};
