/** @type {import('jest').Config} */
module.exports = {
  // テスト環境はNode.js
  testEnvironment: 'node',

  // テストファイルの場所
  testMatch: ['**/__tests__/**/*.test.js', '**/tests/**/*.test.js'],

  // カバレッジの設定
  coverageDirectory: 'coverage',
  coverageReporters: ['lcov', 'text'],

  // カバレッジ計測の対象ファイル
  collectCoverageFrom: [
    'src/**/*.js',
  ],
};
