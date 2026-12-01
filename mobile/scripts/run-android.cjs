const fs = require('node:fs');
const path = require('node:path');
const { spawnSync, spawn } = require('node:child_process');
const { createHash } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const env = { ...process.env };
const args = process.argv.slice(2);
const cli = path.join(root, 'node_modules', 'expo', 'bin', 'cli');
let binary;

if (process.platform === 'win32') {
  // Emulator/USB devices reach Metro via adb reverse, without LAN/firewall issues.
  env.REACT_NATIVE_PACKAGER_HOSTNAME ||= '127.0.0.1';
  const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT
    || (env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Android', 'Sdk'));
  if (sdk && fs.existsSync(sdk)) env.ANDROID_HOME = sdk;

  // Gradle canonicalizes SUBST/junction paths, so use a physical short build
  // cache. Metro still runs against the original checkout for live editing.
  if (root.length > 60 && !args.includes('--help') && !args.includes('-h') && !args.includes('--binary')) {
    if (args.includes('--variant')) throw new Error('The Windows short-path helper currently supports the default debug build only.');
    if (!fs.existsSync(path.join(root, 'android', 'gradlew.bat'))) {
      const prebuild = spawnSync(process.execPath, [cli, 'prebuild', '--platform', 'android', '--no-install'], {
        cwd: root, env, stdio: 'inherit',
      });
      if (prebuild.error || prebuild.status !== 0) {
        process.exitCode = prebuild.status || 1;
        if (prebuild.error) console.error(prebuild.error.message);
        return;
      }
    }
    const cacheKey = createHash('sha1').update(root.toLowerCase()).digest('hex').slice(0, 8);
    const cache = path.resolve(env.DMS_ANDROID_BUILD_DIR || path.join(path.parse(root).root, `dms-build-${cacheKey}`));
    const contains = (parent, child) => {
      const relative = path.relative(parent, child);
      return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
    };
    if (contains(root, cache) || contains(cache, root)) {
      throw new Error('The native build cache must be separate from the source checkout.');
    }
    const markerName = '.dms-mobile-build-cache';
    const marker = path.join(cache, markerName);
    if (fs.existsSync(cache) && (!fs.existsSync(marker) || fs.readFileSync(marker, 'utf8') !== root)) {
      throw new Error(`Not modifying an unknown build-cache directory: ${cache}\n` +
        'Delete that folder (it only holds throwaway build output) or set DMS_ANDROID_BUILD_DIR to another short path.');
    }
    fs.mkdirSync(cache, { recursive: true });
    fs.writeFileSync(marker, root);
    console.log(`Synchronizing native build cache: ${cache}`);
    const excludes = [
      '.git', '.cxx', '.gradle', path.join(root, '.expo'), path.join(root, 'dist'),
      path.join(root, 'android', 'build'), path.join(root, 'android', 'app', 'build'),
      path.join(root, 'node_modules', 'react-native-screens', 'android', 'build'),
      path.join(root, 'node_modules', 'react-native-safe-area-context', 'android', 'build'),
      path.join(root, 'node_modules', 'expo', 'node_modules', 'expo-modules-core', 'android', 'build'),
    ];
    const copyLog = path.join(env.TEMP || env.LOCALAPPDATA, 'dms-mobile-sync.log');
    const copy = spawnSync('robocopy.exe', [root, cache, '/MIR', '/MT:8', '/XJ', '/NFL', '/NDL', '/NJH', '/NJS', '/NP', `/LOG:${copyLog}`,
      '/XD', ...excludes, '/XF', markerName], { stdio: 'inherit' });
    if (copy.error || copy.status === null || copy.status >= 8) {
      throw copy.error || new Error(`Native build-cache synchronization failed (${copy.status}); see ${copyLog}.`);
    }
    const build = spawnSync(env.ComSpec || 'cmd.exe', ['/d', '/s', '/c',
      'gradlew.bat app:assembleDebug -x lint -x test --build-cache --init-script ../scripts/android-short-path.init.gradle -PreactNativeDevServerPort=8081 -PreactNativeArchitectures=x86_64,arm64-v8a'], {
      cwd: path.join(cache, 'android'), env, stdio: 'inherit',
    });
    if (build.error || build.status !== 0) {
      process.exitCode = build.status || 1;
      if (build.error) console.error(build.error.message);
      return;
    }
    binary = path.join(cache, 'android', 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk');
  }
}

const child = spawn(process.execPath, [cli, 'run:android', ...(binary ? ['--binary', binary] : []), ...args], {
  cwd: root, env, stdio: 'inherit',
});
child.on('error', (error) => { console.error(error.message); process.exitCode = 1; });
child.on('exit', (code) => { process.exitCode = code ?? 1; });
