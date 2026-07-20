"use client";

import { useState, useCallback } from "react";
import { Canvas } from "@react-three/fiber";
import { PCFSoftShadowMap } from "three";
import { Leva, useControls } from "leva";
import { LEVA_THEME } from "@/components/shared/theme";
import type { SceneMode } from "@/components/playground/SceneContent";
import UIOverlay from "@/components/overlay/UIOverlay";
import OverlayButtons from "@/components/overlay/OverlayButtons";
import LoadingOverlay from "@/components/overlay/LoadingOverlay";
import { useImmersive } from "@/components/overlay/useImmersive";
import {
  SKY_PRESETS,
  type SkyPreset,
  type SkyMode,
} from "@/components/skyDome/constants";
import { GRASS_PRESETS } from "@/components/grassField/presets";
import ProceduralSceneContent from "./ProceduralSceneContent";
import OverlaySwitcher from "./OverlaySwitcher";

const SKY_CHOICES: SkyMode[] = ["day", "sunset", "night"];
const CAMERA_FAR = 3000;

export default function ProceduralCanvas() {
  const [hideLeva, setHideLeva] = useState(true);
  const [isLoadingModel, setIsLoadingModel] = useState(true);
  const { immersive, toggle: toggleImmersive } = useImmersive();

  const [activePreset, setActivePreset] = useState<SkyPreset>(SKY_PRESETS.day);
  const [grassPreset, setGrassPreset] = useState("default");
  const [skyMode, setSkyMode] = useState<SkyMode>("day");

  const handleModelLoaded = useCallback(() => {
    setIsLoadingModel(false);
  }, []);

  const handlePresetChange = useCallback((preset: SkyPreset) => {
    setActivePreset(preset);
  }, []);

  const { mode } = useControls("Procedural Scene", {
    mode: {
      value: "Background" as SceneMode,
      options: ["Background", "Frame"] as SceneMode[],
      label: "Mode",
    },
  });

  return (
    <>
      <Leva
        theme={LEVA_THEME}
        titleBar={{ title: "CONTROLS" }}
        collapsed={false}
        flat={false}
        oneLineLabels={false}
        hidden={hideLeva || immersive}
      />
      <div style={{ position: "fixed", inset: 0 }}>
        <Canvas
          shadows={{ type: PCFSoftShadowMap }}
          camera={{ position: [8, 6, 8], fov: 50, near: 0.1, far: CAMERA_FAR }}
          gl={{ antialias: true, alpha: false }}
          dpr={1.2}
          style={{ background: "#0d1a10" }}
        >
          <ProceduralSceneContent
            mode={mode}
            activePreset={activePreset}
            onPresetChange={handlePresetChange}
            grassPreset={grassPreset}
            skyMode={skyMode}
            onModelLoaded={handleModelLoaded}
          />
        </Canvas>
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundColor: activePreset.filter.color,
            opacity: activePreset.filter.opacity,
            mixBlendMode: "color",
            pointerEvents: "none",
          }}
        />
      </div>
      {!immersive && (
        <UIOverlay
          mode={mode}
          title="PROCEDURAL TERRAIN"
          subtitle="Infinite generated islands with stylized shaders"
        />
      )}
      {!immersive && (
        <OverlaySwitcher
          rows={[
            {
              label: "Season",
              active: grassPreset,
              onSelect: setGrassPreset,
              options: Object.entries(GRASS_PRESETS).map(([key, p]) => ({
                key,
                label: p.label,
              })),
            },
            {
              label: "Sky",
              active: skyMode,
              onSelect: (key) => setSkyMode(key as SkyMode),
              options: SKY_CHOICES.map((key) => ({
                key,
                label: SKY_PRESETS[key].label,
              })),
            },
          ]}
        />
      )}
      <OverlayButtons
        hideLeva={hideLeva}
        onToggleLeva={() => setHideLeva((v) => !v)}
        immersive={immersive}
        onToggleImmersive={toggleImmersive}
      />
      <LoadingOverlay visible={isLoadingModel} />
    </>
  );
}
