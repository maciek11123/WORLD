"use client";

import { Suspense, useCallback, useState } from "react";
import SceneCamera from "@/components/playground/SceneCamera";
import SceneEnvironment from "@/components/playground/SceneEnvironment";
import PostProcessing from "@/components/playground/PostProcessing";
import type { SceneMode } from "@/components/playground/SceneContent";
import SkyDome from "@/components/skyDome/SkyDome";
import type { SkyPreset, SkyMode } from "@/components/skyDome/constants";
import InfiniteTerrain from "@/components/terrainField/InfiniteTerrain";
import WaterFloor from "@/components/waterFloor";
import GrassLighting from "./GrassLighting";
import ShadowController from "./ShadowController";

interface InfiniteSceneContentProps {
  mode: SceneMode;
  activePreset: SkyPreset;
  onPresetChange: (preset: SkyPreset) => void;
  grassPreset: string;
  skyMode: SkyMode;
  onModelLoaded?: () => void;
}

export default function InfiniteSceneContent({
  mode,
  activePreset,
  onPresetChange,
  grassPreset,
  skyMode,
  onModelLoaded,
}: InfiniteSceneContentProps) {
  const [bakeSignal, setBakeSignal] = useState(0);
  const handleLoaded = useCallback(() => {
    setBakeSignal((n) => n + 1);
    onModelLoaded?.();
  }, [onModelLoaded]);

  return (
    <>
      <SceneCamera
        folder="Infinite Camera"
        azimuth={41}
        polar={72}
        radius={30}
        maxDistance={500}
      />
      <GrassLighting preset={activePreset} />
      <ShadowController rebakeSignal={bakeSignal} />
      <SceneEnvironment
        folder="Infinite Environment"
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
        <InfiniteTerrain
          preset={grassPreset}
          wireframe={mode === "Frame"}
          onLoaded={handleLoaded}
        />
        {/* Sits just below y = 0 so shorelines clip through the terrain nicely.
            Fade pushed out + a bigger plane so zoomed-out views keep water. */}
        <WaterFloor
          deepOpacityOverride={0.8}
          fadeDistanceOverride={700}
          planeSize={1600}
        />
      </Suspense>
      <PostProcessing
        folder="Infinite Postprocessing"
        defaults={{ intensity: 0.3, radius: 0.15, threshold: 0.06 }}
      />
    </>
  );
}
