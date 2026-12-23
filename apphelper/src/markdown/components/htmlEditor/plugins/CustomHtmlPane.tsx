import React from "react";
import { Box, Typography } from "@mui/material";
import { Locale } from "../../../../helpers/Locale";

/** Read-only view of HTML the visual editor can't edit without losing its design. */
export default function CustomHtmlPane({ html }: { html: string }) {
  return (
    <Box sx={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column" }}>
      <iframe sandbox="" srcDoc={html} title={Locale.label("htmlEditor.customHtmlTitle", "Custom HTML")} style={{ flex: 1, minHeight: 0, width: "100%", border: "none", background: "#fff" }} />
      <Typography variant="caption" color="text.secondary" sx={{ pt: 0.5 }}>{Locale.label("htmlEditor.customHtml")}</Typography>
    </Box>
  );
}
