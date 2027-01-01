module.exports = {
  preset: 'jest-expo',
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
    // Same encoders, packaged for Node. Jest cannot load the .mjs file the app uses.
    '^bwip-js/generic$': '<rootDir>/node_modules/bwip-js/dist/bwip-js-node.js',
  },
};
