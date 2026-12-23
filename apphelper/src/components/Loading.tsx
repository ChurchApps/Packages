"use client";

import React from "react";
import { Dots } from "react-activity";
import "react-activity/dist/Dots.css";
import { Locale } from "../helpers/Locale";

interface Props { size?: "sm" | "md" | "lg", loadingText?: string, color?: string }

export const Loading: React.FC<Props> = (props) => {

  const getContents = () => {
    const text = (props.loadingText) ? props.loadingText : Locale.label("common.loading", "Loading");

    let defaultColor = "#222";
    if (typeof document !== "undefined" && document.body.classList.contains("dark-theme")) {
      defaultColor = "#fff";
    }
    const color = (props.color) ? props.color : defaultColor;

    let result = <><Dots speed={0.8} animating={true} size={32} color={color} /><p style={{ color: color }}>{text}</p></>;
    switch (props.size) {
      case "sm":
        result = <><Dots speed={0.8} animating={true} size={20} color={color} /><p style={{ fontSize: 12, color: color }}>{text}</p></>;
        break;
      case "lg":
        result = <><Dots speed={0.8} animating={true} size={48} color={color} /><p style={{ fontSize: 30, color: color }}>{text}</p></>;
        break;
    }
    return result;
  };

  return (
    <div id="loading-component" style={{ textAlign: "center", fontFamily: "Roboto" }}>
      {getContents()}
    </div>
  );
};
