console.log("⚡ [RUN-TESTS] Starting test execution...");
const { spawn } = require('child_process');
const path = require('path');

const child = spawn('node', ['verify-all.js'], {
  cwd: __dirname,
  stdio: 'inherit'
});

child.on('exit', (code) => {
  console.log(`\n🏁 [RUN-TESTS] Finished with exit code: ${code}`);
  process.exit(code || 0);
});
