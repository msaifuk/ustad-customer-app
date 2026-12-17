// Default Expo setup. The only addition: in the *browser* build used by the automated
// screen tests (e2e/), the two native-only map modules are swapped for simple
// stand-ins. Phone builds (Android/iOS) are not affected.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
const webShims = {
  'react-native-maps': path.resolve(__dirname, 'e2e/shims/maps.js'),
  'react-native-webview': path.resolve(__dirname, 'e2e/shims/webview.js'),
};
const upstream = config.resolver.resolveRequest;
const E2E = !!process.env.EXPO_PUBLIC_API_URL; // set only for the browser test build
const alertShim = path.resolve(__dirname, 'e2e/shims/alert.js');
config.resolver.resolveRequest = (context, name, platform) => {
  if (platform === 'web' && webShims[name]) return { type: 'sourceFile', filePath: webShims[name] };
  // Test build: pop-ups the tests can answer (the browser version of Alert does nothing).
  if (E2E && platform === 'web' && /^react-native-web\/dist\/(cjs\/)?exports\/Alert(\/index(\.js)?)?$/.test(name)
      && context.originModulePath !== alertShim) {
    return { type: 'sourceFile', filePath: alertShim };
  }
  return upstream ? upstream(context, name, platform) : context.resolveRequest(context, name, platform);
};
module.exports = config;
