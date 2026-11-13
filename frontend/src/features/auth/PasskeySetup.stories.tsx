import { PasskeySetup } from "./PasskeySetup";
export default { title: "Expo/Auth/Passkey setup", component: PasskeySetup };
export const Ready = { args: { busy: false, onAdd: async () => {} } };
export const Adding = { args: { busy: true, onAdd: async () => {} } };
export const Cancelled = {
  args: {
    busy: false,
    onAdd: async () => {
      throw new Error(
        "No passkey was added. Try again or choose a different device or passkey provider.",
      );
    },
  },
};
