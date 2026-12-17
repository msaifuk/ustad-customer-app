// Browser stand-in for react-native-maps (screen tests only).
import React from 'react';
import { View } from 'react-native';

const Box = ({ style, children }) => <View style={[{ backgroundColor: '#e6e9ef' }, style]} testID="map">{children}</View>;
export default Box;
export const Marker = () => null;
export const Polyline = () => null;
export const PROVIDER_GOOGLE = 'google';
