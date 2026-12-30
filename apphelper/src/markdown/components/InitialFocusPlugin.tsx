import { useEffect } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import type { LexicalEditor } from "lexical";

/** True while the cursor is in a field outside this editor. */
export const isAnotherFieldInUse = (editor: LexicalEditor): boolean => {
  const active = document.activeElement;
  return !!active?.matches("input, textarea, select, [contenteditable='true']") && !editor.getRootElement()?.contains(active);
};

/** Puts the cursor in the editor when it opens, unless someone is already in another field. The editor loads late, so taking the focus then would send what they are typing into the editor. */
export function InitialFocusPlugin(): null {
  const [editor] = useLexicalComposerContext();
  useEffect(() => {
    if (isAnotherFieldInUse(editor)) return;
    editor.focus(() => editor.getRootElement()?.focus({ preventScroll: true }));
  }, [editor]);
  return null;
}
