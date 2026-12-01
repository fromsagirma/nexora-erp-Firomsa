
export default {
  testEnvironment: "node",
  transform: {
    "^.+\\.js$": "babel-jest",
  },
  transformIgnorePatterns: [
    "/node_modules/(?!(.*\\.mjs$))"
  ],
  moduleFileExtensions: ["js", "json", "mjs"],
  testMatch: ["**/__tests__/**/*.test.js", "**/*.test.js"],
  testPathIgnorePatterns: ["/node_modules/", "/dist/"],
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js"],
  testTimeout: 30000,
  collectCoverageFrom: [
    "src/**/*.js",
    "!src/server.js",
    "!src/config/**",
  ],
  coverageDirectory: "coverage",
  verbose: true,
};
