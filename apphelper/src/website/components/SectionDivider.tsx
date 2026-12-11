"use client";

import React from "react";

export type DividerShape = "wave" | "waves" | "slant" | "curve" | "triangle" | "peaks";

export type DividerStyle = "fill" | "lines";

export interface SectionDividerProps {
  shape: DividerShape;
  position: "top" | "bottom";
  color: string;
  height?: number;
  flip?: boolean;
  // "lines" draws the shape's edge as thin strokes instead of a filled band.
  style?: DividerStyle;
  // Accent color for the last line when style is "lines".
  color2?: string;
}

export type SectionDividerConfig = Omit<SectionDividerProps, "position">;

// Each shape's edge across a 1440x100 viewBox. "fill" closes it along the bottom (shaped edge on top);
// a "top" divider flips vertically so the shaped edge points down into the section; "flip" mirrors horizontally.
const EDGE_PATHS: Record<DividerShape, string> = {
  wave: "M0,40 C480,120 960,-40 1440,40",
  waves: "M0,60 C160,100 320,20 480,60 C640,100 800,20 960,60 C1120,100 1280,20 1440,60",
  slant: "M0,100 L1440,0",
  curve: "M0,100 C480,0 960,0 1440,100",
  triangle: "M0,100 L720,20 L1440,100",
  peaks: "M0,100 L240,30 L480,100 L720,30 L960,100 L1200,30 L1440,100"
};

export const parseDividerConfig = (config: any): SectionDividerConfig | null => {
  if (!config || typeof config !== "object" || !config.shape || !EDGE_PATHS[config.shape as DividerShape]) return null;
  const height = config.height != null && config.height !== "" ? Number(config.height) : undefined;
  return {
    shape: config.shape as DividerShape,
    color: config.color || "#ffffff",
    ...(height != null && !isNaN(height) ? { height } : {}),
    flip: config.flip === true || config.flip === "true",
    ...(config.style === "lines" ? { style: "lines" as DividerStyle, color2: config.color2 || config.color || "#ffffff" } : {})
  };
};

export const SectionDivider: React.FC<SectionDividerProps> = ({ shape, position, color, height = 60, flip = false, style = "fill", color2 }) => {
  const edge = EDGE_PATHS[shape];
  if (!edge) return null;
  const scale = [position === "top" ? "scaleY(-1)" : "", flip ? "scaleX(-1)" : ""].filter(Boolean).join(" ");
  // Lines keep their pixel width however the divider is stretched.
  const stroke = { fill: "none", vectorEffect: "non-scaling-stroke" as const };
  return (
    <div className={"sectionDivider" + (style === "lines" ? " sectionDividerLines" : "")} style={{ [position]: 0, height }} aria-hidden="true">
      <svg viewBox="0 0 1440 100" preserveAspectRatio="none" overflow="visible" style={scale ? { transform: scale, transformOrigin: "center" } : undefined}>
        {style === "lines"
          ? (<>
            <path d={edge} stroke={color} strokeWidth={2} {...stroke} />
            <path d={edge} stroke={color} strokeWidth={24} opacity={0.12} transform="translate(0 12)" {...stroke} />
            <path d={edge} stroke={color2 || color} strokeWidth={2} opacity={0.65} transform="translate(0 26)" {...stroke} />
          </>)
          : <path d={edge + " L1440,100 L0,100 Z"} fill={color} />}
      </svg>
    </div>
  );
};
