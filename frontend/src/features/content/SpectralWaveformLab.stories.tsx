import type { Meta, StoryObj } from "@storybook/react-vite";
import { SWRConfig } from "swr";
import { WaveformLabSession } from "../../../.storybook/waveformLab/WaveformLabSession";
import { SpectralWaveformLab } from "../../../.storybook/waveformLab/SpectralWaveformLab.web";

import { storyAudioSources as sources } from "../../../.storybook/waveformLab/storyAudioSources";

const meta = {
  title: "Expo/Audio/Waveform lab",
  component: SpectralWaveformLab,
  parameters: { layout: "fullscreen", controls: { exclude: ["sources"] } },
  decorators: [(Story) => <SWRConfig value={{ provider: () => new Map(), shouldRetryOnError: false }}><WaveformLabSession><Story /></WaveformLabSession></SWRConfig>],
  args: { sources, view: "color-reserve" },
} satisfies Meta<typeof SpectralWaveformLab>;
export default meta;
type Story = StoryObj<typeof meta>;

export const ColorReserve: Story = { args: { view: "color-reserve", initialSource: "atiba" } };
export const Comparison: Story = { args: { view: "comparison" } };
export const MaskingTape: Story = { args: { initialSource: "tape" } };
export const OverheadTremor: Story = { args: { initialSource: "tremor" } };
export const TokenCube: Story = { args: { view: "cube" } };
export const DominantBands: Story = { args: { view: "dominant" } };
export const SpectralAttacks: Story = { args: { view: "attacks", initialSource: "tape" } };
export const Calibration: Story = { args: { sources: [{ id: "calibration", title: "Calibration · silence, bass, mids, treble, mixtures", url: "/storybook/audio/calibration.wav" }] } };
export const Empty: Story = { args: { sources: [] } };
export const Loading: Story = { decorators: [(Story) => <SWRConfig value={{ isPaused: () => true }}><Story /></SWRConfig>] };
export const Unavailable: Story = { args: { sources: [{ id: "missing", title: "Missing recording", url: "/storybook/audio/missing.wav" }] } };

import notes from "../../../.storybook/waveformLab/SpectralWaveformLab.md?raw";
export const ExperimentNotes: Story = { render: () => <article style={{ padding: 24, maxWidth: 900 }}><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", font: "inherit", lineHeight: 1.6 }}>{notes}</pre></article> };
