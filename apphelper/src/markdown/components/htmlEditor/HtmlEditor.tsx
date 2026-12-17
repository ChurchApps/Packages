import React, { Suspense, lazy } from "react";
import { CircularProgress } from "@mui/material";

const HtmlEditorInner = lazy(() => import("./HtmlEditorInner"));

interface Props {
  value?: string;
  onChange?: (html: string) => void;
  style?: React.CSSProperties;
  placeholder?: string;
  readOnly?: boolean;
  /** Keep HTML the visual editor can't represent (tables, images, styled sections) exactly as written; it is then edited in HTML Source. */
  preserveHtml?: boolean;
}

export function HtmlEditor({ value = "", onChange, style, placeholder, readOnly = false, preserveHtml = false }: Props) {
  return (
    <Suspense fallback={<CircularProgress size={20} />}>
      <HtmlEditorInner
        value={value}
        onChange={onChange}
        style={style}
        placeholder={placeholder}
        readOnly={readOnly}
        preserveHtml={preserveHtml}
      />
    </Suspense>
  );
}
