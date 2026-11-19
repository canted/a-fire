// Tests deliberately load Expo's separate React runtime by path. Describe those
// entry points without changing which runtime executes or falling back to any.
declare module "*frontend/node_modules/react/index.js" {
  import React = require("react");
  export = React;
}
declare module "*frontend/node_modules/react-dom/client.js" {
  export * from "react-dom/client";
}
