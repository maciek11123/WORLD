"use client";

import { Suspense, useCallback, useState } from "react";
import SceneCamera from "@/components/playground/SceneCamera";
import SceneEnvironment from "@/components/playground/SceneEnvironment";
import PostProcessing from "@/components/playground/PostProcessing";
import type { SceneMode } from "@/components/playground/SceneContent";
import SkyDome from "@/components/skyDome/SkyDome";
import type { SkyPreset, SkyMode } from "@/components/skyDome/constants";
import ProceduralGrassField from "@/components/grassField/ProceduralGrassField";
import WaterFloor from "@/components/waterFloor";
import { useGrassBreakdown } from "@/components/grassField/debug/GrassBreakdown";
import GrassLighting from "./GrassLighting";
import ShadowController from "./ShadowController";
import { DragonBalls } from "@/components/waterFloor/models/DragonBalls";
import { Feather } from "@/components/waterFloor/models/Feather";

interface ProceduralSceneContentProps {
  mode: SceneMode;
  activePreset: SkyPreset;
  onPresetChange: (preset: SkyPreset) => void;
  grassPreset: string;
  skyMode: SkyMode;
  onModelLoaded?: () => void;
}

export default function ProceduralSceneContent({
  mode,
  activePreset,
  onPresetChange,
  grassPreset,
  skyMode,
  onModelLoaded,
}: ProceduralSceneContentProps) {
  const { hideField, view } = useGrassBreakdown();

  const [bakeSignal, setBakeSignal] = useState(0);
  const handleModelLoaded = useCallback(() => {
    setBakeSignal((n) => n + 1);
    onModelLoaded?.();
  }, [onModelLoaded]);

  return (
    <>
      <SceneCamera folder="Procedural Camera" azimuth={41} polar={73} radius={35.5} />
      <GrassLighting preset={activePreset} />
      <ShadowController rebakeSignal={bakeSignal} />
      <SceneEnvironment
        folder="Grass Environment"
        mode={mode}
        background={false}
        defaults={{ preset: "night", envIntensity: 0 }}
      />
      <SkyDome
        defaultMode="day"
        targetMode={skyMode}
        onPresetChange={onPresetChange}
      />
      <Suspense fallback={null}>
        {/* We place the water floor just above 0 so the shoreline clips through the procedural geometry nicely */}
        <WaterFloor deepOpacityOverride={0.8} />
        <DragonBalls />
        <Feather />
        {!hideField && (
          <ProceduralGrassField
            preset={grassPreset}
            wireframe={mode === "Frame"}
            onLoaded={handleModelLoaded}
          />
        )}
        {view}
      </Suspense>
      <PostProcessing
        folder="Grass Postprocessing"
        defaults={{ intensity: 0.3, radius: 0.15, threshold: 0.06 }}
      />
    </>
  );
}
