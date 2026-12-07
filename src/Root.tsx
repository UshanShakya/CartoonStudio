import React from "react";
import { Composition } from "remotion";
import { SimShort, SIM_FRAMES } from "./videos/sim/Sim";
import { ElecShort, ELEC_FRAMES } from "./videos/elec/Elec";
import { TwinShort, TWIN_FRAMES } from "./videos/twin/Twin";
import { UmbrellaShort, UMBRELLA_FRAMES } from "./videos/umbrella/Umbrella";
import { GenieShort, GENIE_FRAMES } from "./videos/genie/Genie";

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="SimShort"
        component={SimShort}
        durationInFrames={SIM_FRAMES}
        fps={30}
        width={720}
        height={1280}
      />
      <Composition
        id="ElecShort"
        component={ElecShort}
        durationInFrames={ELEC_FRAMES}
        fps={30}
        width={720}
        height={1280}
      />
      <Composition
        id="TwinShort"
        component={TwinShort}
        durationInFrames={TWIN_FRAMES}
        fps={30}
        width={720}
        height={1280}
      />
      <Composition
        id="UmbrellaShort"
        component={UmbrellaShort}
        durationInFrames={UMBRELLA_FRAMES}
        fps={30}
        width={720}
        height={1280}
      />
      <Composition
        id="GenieShort"
        component={GenieShort}
        durationInFrames={GENIE_FRAMES}
        fps={30}
        width={720}
        height={1280}
      />
    </>
  );
};
