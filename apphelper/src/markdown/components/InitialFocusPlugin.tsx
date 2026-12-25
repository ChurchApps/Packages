import { useEffect } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";

/** Puts the cursor in the editor when it opens, unless someone is already in another field. The editor loads late, so taking the focus then would send what they are typing into the editor. */
export function InitialFocusPlugin(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    const active = document.activeElement;
    if (active?.matches("input, textarea, select, [contenteditable='true']")) return;
    editor.focus(() => editor.getRootElement()?.focus({ preventScroll: true }));
  }, [editor]);
  return null;
}
