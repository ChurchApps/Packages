import React, { useState, useEffect } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $generateHtmlFromNodes } from "@lexical/html";
import { TextField, Box } from "@mui/material";
import { cleanHtml } from "../utils/cleanHtml";
import { $importHtml } from "../utils/importHtml";
import { Locale } from "../../../../helpers/Locale";

interface Props {
  isSourceMode: boolean;
  /** HTML kept outside the visual editor; null when the editor holds the content. */
  customHtml: string | null;
  onSourceChange?: (html: string) => void;
}

export default function HtmlSourcePlugin({ isSourceMode, customHtml, onSourceChange }: Props) {
  const [editor] = useLexicalComposerContext();
  const [htmlSource, setHtmlSource] = useState("");
  const [prevIsSourceMode, setPrevIsSourceMode] = useState(false);

  // Get HTML from editor when switching to source mode
  useEffect(() => {
    if (isSourceMode && !prevIsSourceMode && customHtml !== null) {
      setHtmlSource(customHtml);
    } else if (isSourceMode && !prevIsSourceMode) {
      editor.getEditorState().read(() => {
        const rawHtml = $generateHtmlFromNodes(editor);
        const cleanedHtml = cleanHtml(rawHtml);
        setHtmlSource(cleanedHtml);
      });
    }
    setPrevIsSourceMode(isSourceMode);
  }, [isSourceMode, prevIsSourceMode, customHtml, editor]);

  // Update editor when leaving source mode
  useEffect(() => {
    if (!isSourceMode && prevIsSourceMode && customHtml === null) {
      editor.update(() => {
        $importHtml(editor, htmlSource);
      });
    }
  }, [isSourceMode, prevIsSourceMode, htmlSource, customHtml, editor]);

  // Update HTML on editor changes when not in source mode
  useEffect(() => {
    if (!isSourceMode) {
      return editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          const rawHtml = $generateHtmlFromNodes(editor);
          const cleanedHtml = cleanHtml(rawHtml);
          setHtmlSource(cleanedHtml);
        });
      });
    }
  }, [editor, isSourceMode]);

  if (!isSourceMode) {
    return null;
  }

  return (
    <Box sx={{
      position: "absolute",
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      bgcolor: "background.paper",
      zIndex: 10,
      display: "flex",
      flexDirection: "column"
    }}>
      <TextField
        multiline
        fullWidth
        value={htmlSource}
        onChange={(e) => {
          setHtmlSource(e.target.value);
          onSourceChange?.(e.target.value);
        }}
        placeholder={Locale.label("htmlEditor.enterHtml", "Enter HTML code...")}
        variant="outlined"
        sx={{
          flex: 1,
          height: "100%",
          "& .MuiOutlinedInput-root": {
            height: "100%",
            alignItems: "flex-start",
            fontFamily: 'Monaco, Consolas, "Courier New", monospace',
            fontSize: "14px",
            padding: "15px 10px",
            "& fieldset": { border: "none" }
          },
          "& .MuiOutlinedInput-input": {
            height: "100%",
            minHeight: "150px",
            overflow: "auto",
            padding: 0,
            backgroundColor: "background.default",
            color: "text.primary",
            resize: "none"
          }
        }}
      />
    </Box>
  );
}
