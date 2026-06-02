// Web stub — react-native-maps is not supported on web
const React = require("react");
const { View } = require("react-native");

const MapView = (props) => React.createElement(View, { style: props.style });
MapView.Animated = MapView;

const Marker = () => null;
const Polyline = () => null;
const Polygon = () => null;
const Circle = () => null;
const Callout = () => null;
const Overlay = () => null;

const PROVIDER_GOOGLE = "google";
const PROVIDER_DEFAULT = null;

module.exports = {
  default: MapView,
  MapView,
  Marker,
  Polyline,
  Polygon,
  Circle,
  Callout,
  Overlay,
  PROVIDER_GOOGLE,
  PROVIDER_DEFAULT,
};
