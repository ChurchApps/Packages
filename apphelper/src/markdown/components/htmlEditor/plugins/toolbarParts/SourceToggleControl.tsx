import React from "react";
import { IconButton, Tooltip } from "@mui/material";
import { Code, CodeOff } from "@mui/icons-material";
import { Locale } from "../../../../../helpers/Locale";

interface Props {
  isSourceMode?: boolean;
  setIsSourceMode?: (value: boolean) => void;
}

export function SourceToggleControl({ isSourceMode = false, setIsSourceMode }: Props) {
  if (!setIsSourceMode) return null;
  return (
    <Tooltip title={isSourceMode ? Locale.label("htmlEditor.visualEditor", "Visual Editor") : Locale.label("htmlEditor.htmlSource", "HTML Source")}>
      <IconButton onClick={() => setIsSourceMode(!isSourceMode)} className={isSourceMode ? "active" : ""} size="small">
        {isSourceMode ? <Code /> : <CodeOff />}
      </IconButton>
    </Tooltip>
  );
}

