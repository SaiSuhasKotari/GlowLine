// Builds the Windows app into dist/Glowline-win32-x64 (run: npm run build)
const fs = require('node:fs');
const path = require('path');
const { packager } = require('@electron/packager');
const root = path.join(__dirname, '..');

async function main() {
  const outputPaths = await packager({
    dir: path.join(root, 'app'),
    out: path.join(root, 'dist'),
    overwrite: true,
    platform: 'win32',
    arch: 'x64',
    electronVersion: '38.2.0',
    name: 'Glowline',
    executableName: 'Glowline',
    appVersion: '1.1.0',
    electronZipDir: path.join(root, '..', 'build-cache'),
    icon: path.join(__dirname, 'icon.ico'),
    asar: false,
    win32metadata: {
      CompanyName: 'Glowline',
      FileDescription: 'Glowline',
      ProductName: 'Glowline',
      InternalName: 'Glowline'
    }
  });

  const expectedOutput = path.join(root, 'dist', 'Glowline-win32-x64');
  if (!fs.existsSync(expectedOutput)) {
    throw new Error(`Packager finished without creating ${expectedOutput}. Returned: ${outputPaths.join(', ')}`);
  }

  console.log('Built:', outputPaths.join(', '));
}

main().catch(error => {
  console.error('Build failed:', error.stack || error.message);
  process.exitCode = 1;
});
