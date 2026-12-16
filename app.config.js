// Adds settings that must not live in app.json.
// GOOGLE_MAPS_API_KEY comes from the EAS environment variables (expo.dev → project →
// Environment variables), never from the code. Without it the app keeps the old web map.
module.exports = ({ config }) => {
  const key = process.env.GOOGLE_MAPS_API_KEY || '';
  return {
    ...config,
    android: {
      ...config.android,
      ...(key ? { config: { ...(config.android && config.android.config), googleMaps: { apiKey: key } } } : {}),
    },
    extra: { ...config.extra, googleMaps: !!key },
  };
};
