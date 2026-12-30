import { useEffect, useRef } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $getRoot, $setSelection } from "lexical";
import { $importHtml } from "../utils/importHtml";
import { isAnotherFieldInUse } from "../../InitialFocusPlugin";

interface Props {
  value: string;
  skipImport?: boolean;
}

export default function ControlledEditorPlugin({ value, skipImport = false }: Props) {
  const [editor] = useLexicalComposerContext();
  const isInitialized = useRef(false);
  const lastValue = useRef(value);

  useEffect(() => {
    if (skipImport) {
      isInitialized.current = true;
      lastValue.current = value;
      return;
    }
    // Only update if this is the initial load or if the external value actually changed
    // (not from internal editor changes)
    if (!isInitialized.current || (value !== lastValue.current && value)) {
      editor.update(() => {
        // Only clear and set content on initial load or when external value changes
        if (!isInitialized.current) {
          $getRoot().clear();
          $importHtml(editor, value);
          // Importing selects the end of the text, and the browser moves the focus along with a selection.
          if (isAnotherFieldInUse(editor)) $setSelection(null);
        }
      });
      isInitialized.current = true;
      lastValue.current = value;
    }
  }, [value, editor, skipImport]);

  return null;
}
