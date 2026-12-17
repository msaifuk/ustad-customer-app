// Screen tests only (browser test build): React Native's pop-ups with buttons do nothing
// in a browser, so show them as browser dialogs. OK = the main (last non-cancel) button,
// Cancel = the cancel button.
const real = require('react-native-web/dist/exports/Alert');
const Alert = real.default || real;
Alert.alert = (title, message, buttons) => {
  const text = [title, message].filter(Boolean).join('\n\n');
  const list = buttons && buttons.length ? buttons : [{ text: 'OK' }];
  const cancel = list.find((b) => b.style === 'cancel');
  const main = [...list].reverse().find((b) => b.style !== 'cancel') || list[list.length - 1];
  const yes = list.length > 1 ? window.confirm(text) : (window.alert(text), true);
  const b = yes ? main : cancel;
  if (b && b.onPress) setTimeout(() => b.onPress(), 0);
};
module.exports = real;
