const { spawn } = require('node:child_process');

const PORT = 8797;

/** Asks the backend itself which contract it speaks. Tests for a newer one are then skipped, visibly. */
async function apiVersion(cwd) {
  if (!cwd) return null;
  const server = spawn(process.execPath, ['src/server.mjs'], {
    cwd,
    env: { ...process.env, WHISTLE_MODE: 'mock', PORT: String(PORT), WHISTLE_MOCK_DB_DIR: '' },
    stdio: 'ignore',
  });
  try {
    for (let i = 0; i < 100; i++) {
      await new Promise((done) => setTimeout(done, 100));
      const health = await fetch(`http://127.0.0.1:${PORT}/v1/health`).then((r) => r.json(), () => null);
      if (health) return health.data.api_version;
    }
    return null;
  } finally {
    server.kill('SIGINT');
  }
}

/** Runs the app's own code against the real mock backend. Needs WHISTLE_SERVER_DIR. */
module.exports = async () => {
  const version = await apiVersion(process.env.WHISTLE_SERVER_DIR);
  console.log(`The backend speaks contract ${version}.`);
  return {
    preset: 'jest-expo',
    testEnvironment: 'node',
    testMatch: ['<rootDir>/test/contract/**/*.test.ts'],
    testTimeout: 60_000,
    maxWorkers: 1,
    globals: { API_VERSION: version },
  };
};
