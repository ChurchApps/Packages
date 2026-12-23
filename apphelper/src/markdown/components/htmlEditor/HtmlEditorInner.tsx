import React, { useEffect, useState } from "react";
import { $generateHtmlFromNodes } from "@lexical/html";
import { InitialConfigType, LexicalComposer } from "@lexical/react/LexicalComposer";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { HistoryPlugin } from "@lexical/react/LexicalHistoryPlugin";
import { RichTextPlugin } from "@lexical/react/LexicalRichTextPlugin";
import { AutoFocusPlugin } from "@lexical/react/LexicalAutoFocusPlugin";
import { LexicalErrorBoundary } from "@lexical/react/LexicalErrorBoundary";
import { ListPlugin } from "@lexical/react/LexicalListPlugin";
// import { CheckListPlugin } from '@lexical/react/LexicalCheckListPlugin'; // Checklist removed
import { TabIndentationPlugin } from "@lexical/react/LexicalTabIndentationPlugin";
// import { TablePlugin } from '@lexical/react/LexicalTablePlugin'; // Table removed
import { HorizontalRulePlugin } from "@lexical/react/LexicalHorizontalRulePlugin";
// import { CodeHighlightPlugin } from '@lexical/react/LexicalCodeHighlightPlugin';
import { ListNode, ListItemNode } from "@lexical/list";
import { HeadingNode, QuoteNode } from "@lexical/rich-text";
import { CodeNode, CodeHighlightNode } from "@lexical/code";
// import { TableNode, TableCellNode, TableRowNode } from '@lexical/table'; // Table nodes removed
import { HorizontalRuleNode } from "@lexical/react/LexicalHorizontalRuleNode";
import { LinkNode } from "@lexical/link";
import { AutoLinkNode } from "@lexical/link";

import HtmlToolbarPlugin from "./plugins/HtmlToolbarPlugin";
import FloatingTextFormatToolbarPlugin from "./plugins/FloatingTextFormatToolbarPlugin";
import FloatingLinkEditorPlugin from "./plugins/FloatingLinkEditorPlugin";
import AutoLinkPlugin from "./plugins/AutoLinkPlugin";
import ListMaxIndentLevelPlugin from "./plugins/ListMaxIndentLevelPlugin";
import ReadOnlyPlugin from "./plugins/ReadOnlyPlugin";
import ControlledEditorPlugin from "./plugins/ControlledEditorPlugin";
import HtmlSourcePlugin from "./plugins/HtmlSourcePlugin";
import theme from "./theme";
import "./editor.css";
import { cleanHtml } from "./utils/cleanHtml";
import { isCustomHtml } from "./utils/customHtml";
import { styledTextImport } from "./utils/importHtml";
import CustomHtmlPane from "./plugins/CustomHtmlPane";
import CustomLinkNodePlugin from "./plugins/customLink/CustomLinkNodePlugin";
import { CustomLinkNode } from "./plugins/customLink/CustomLinkNode";
import { Locale } from "../../../helpers/Locale";

interface Props {
  value: string;
  onChange?: (html: string) => void;
  style?: React.CSSProperties;
  placeholder?: string;
  readOnly?: boolean;
  preserveHtml?: boolean;
}

// Plugin to handle HTML generation on editor changes
function HtmlOnChangePlugin({ onChange }: { onChange?: (html: string) => void }) {
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (!onChange) return;

    return editor.registerUpdateListener(({ editorState }) => {
      // Unmounting commits once more; reporting it would overwrite what the parent has just loaded.
      if (!editor.getRootElement()) return;
      editor.update(() => {
        const rawHtml = $generateHtmlFromNodes(editor);
        const cleanedHtml = cleanHtml(rawHtml);
        onChange(cleanedHtml);
      });
    });
  }, [editor, onChange]);

  return null;
}

export default function HtmlEditorInner({ value, onChange, style, placeholder = Locale.label("htmlEditor.startTyping", "Start typing..."), readOnly = false, preserveHtml = false }: Props) {
  const [floatingAnchorElem, setFloatingAnchorElem] = useState<HTMLDivElement | null>(null);
  const [isLinkEditMode, setIsLinkEditMode] = useState(false);
  const [isSourceMode, setIsSourceMode] = useState(false);
  // Set while the HTML can't go through Lexical without losing its design; it is then the source of truth.
  const [customHtml, setCustomHtml] = useState<string | null>(() => (preserveHtml && isCustomHtml(value) ? value : null));
  const isCustom = customHtml !== null;
  const hideVisual = isSourceMode || isCustom;

  const handleSourceChange = (html: string) => {
    setCustomHtml(isCustomHtml(html) ? html : null);
    onChange?.(html);
  };

  const onRef = (_floatingAnchorElem: HTMLDivElement) => {
    if (_floatingAnchorElem !== null) {
      setFloatingAnchorElem(_floatingAnchorElem);
    }
  };

  const initialConfig: InitialConfigType = {
    namespace: "HtmlEditor",
    theme,
    onError: (error: Error) => {
      console.error(error);
    },
    nodes: [
      HeadingNode,
      ListNode,
      ListItemNode,
      QuoteNode,
      CodeNode,
      CodeHighlightNode,
      // TableNode, TableCellNode, TableRowNode, // Table nodes removed
      HorizontalRuleNode,
      LinkNode,
      AutoLinkNode,
      CustomLinkNode,
      {
        replace: LinkNode,
        with: (node: LinkNode) => (
          new CustomLinkNode(node.getURL(), node.getTarget() ?? undefined, [])
        ),
        withKlass: CustomLinkNode
      }
    ],
    html: { import: styledTextImport },
    editorState: undefined
  };


  return (
    <LexicalComposer initialConfig={initialConfig}>
      <div className="editor-container" style={style}>
        <HtmlToolbarPlugin
          setIsLinkEditMode={setIsLinkEditMode}
          isSourceMode={isSourceMode}
          setIsSourceMode={setIsSourceMode}
          formattingDisabled={isCustom}
        />
        <div className="editor-inner" style={{ position: "relative", minHeight: isCustom ? "300px" : "150px" }}>
          <RichTextPlugin
            contentEditable={
              <div className="editor-scroller" style={{ display: hideVisual ? "none" : "block" }}>
                <div className="editor" ref={onRef}>
                  <ContentEditable className="editor-input" />
                </div>
              </div>
            }
            placeholder={<div className="editor-placeholder" style={{ display: hideVisual ? "none" : "block" }}>{placeholder}</div>}
            ErrorBoundary={LexicalErrorBoundary}
          />
          {!isCustom && !(preserveHtml && isSourceMode) && <HtmlOnChangePlugin onChange={onChange} />}
          <HistoryPlugin />
          <AutoFocusPlugin />
          <ListPlugin />
          {/* <CheckListPlugin /> */}
          <TabIndentationPlugin />
          {/* <TablePlugin /> */}
          <HorizontalRulePlugin />
          {/* <CodeHighlightPlugin /> */}
          <AutoLinkPlugin />
          <ListMaxIndentLevelPlugin maxDepth={7} />
          {readOnly && <ReadOnlyPlugin readOnly={readOnly} />}
          <ControlledEditorPlugin value={value} skipImport={isCustom} />
          <HtmlSourcePlugin isSourceMode={isSourceMode} customHtml={customHtml} onSourceChange={preserveHtml ? handleSourceChange : undefined} />
          {isCustom && !isSourceMode && <CustomHtmlPane html={customHtml} />}
          <CustomLinkNodePlugin />
          {floatingAnchorElem && !hideVisual && (
            <>
              <FloatingTextFormatToolbarPlugin anchorElem={floatingAnchorElem} />
              <FloatingLinkEditorPlugin
                anchorElem={floatingAnchorElem}
                isLinkEditMode={isLinkEditMode}
                setIsLinkEditMode={setIsLinkEditMode}
              />
            </>
          )}
        </div>
      </div>
    </LexicalComposer>
  );
}
