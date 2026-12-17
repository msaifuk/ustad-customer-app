// Browser stand-in for react-native-webview (screen tests only): a grey box labelled "Map".
import React, { forwardRef, useImperativeHandle } from 'react';
import { View, Text } from 'react-native';

export const WebView = forwardRef(function WebView({ style }, ref) {
  useImperativeHandle(ref, () => ({ injectJavaScript: () => {}, postMessage: () => {}, reload: () => {} }));
  return (
    <View style={[{ backgroundColor: '#e6e9ef', alignItems: 'center', justifyContent: 'center', minHeight: 120 }, style]} testID="map">
      <Text style={{ color: '#7a7f92' }}>Map</Text>
    </View>
  );
});
export default WebView;
