import type { Meta, StoryObj } from "@storybook/react-vite";
import { DemoArrivalView } from "./DemoArrival";
const meta = { title: "Auth/Demo arrival", component: DemoArrivalView, args: { available: true, ready: true, busy: false, onOpen: () => {} } } satisfies Meta<typeof DemoArrivalView>;
export default meta;
type Story = StoryObj<typeof meta>;
export const Ready: Story = {};
export const Opening: Story = { args: { busy: true } };
export const MissingLink: Story = { args: { available: false } };
export const Expired: Story = { args: { error: "Demo link expired or revoked" } };
