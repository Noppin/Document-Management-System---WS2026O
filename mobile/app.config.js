module.exports = {
  expo: {
    name: 'DMS Mobile',
    slug: 'dms-mobile',
    version: '1.0.0',
    scheme: 'dms-mobile',
    orientation: 'portrait',
    userInterfaceStyle: 'light',
    ios: {
      bundleIdentifier: 'at.fhtw.dms.mobile',
      infoPlist: { NSAppTransportSecurity: { NSAllowsArbitraryLoads: true } },
    },
    android: { package: 'at.fhtw.dms.mobile' },
    plugins: [
      'expo-secure-store',
      'expo-web-browser',
      ['expo-build-properties', { android: { usesCleartextTraffic: true } }],
    ],
  },
};
