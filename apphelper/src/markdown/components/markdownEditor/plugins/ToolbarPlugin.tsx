import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { SELECTION_CHANGE_COMMAND, FORMAT_TEXT_COMMAND, $getSelection, $isRangeSelection, $createParagraphNode, $getNodeByKey, $getRoot } from "lexical";
import { $wrapNodes, $isAtNodeEnd } from "@lexical/selection";
import { $getNearestNodeOfType, mergeRegister } from "@lexical/utils";
import { INSERT_ORDERED_LIST_COMMAND, INSERT_UNORDERED_LIST_COMMAND, REMOVE_LIST_COMMAND, $isListNode, ListNode } from "@lexical/list";
import { createPortal } from "react-dom";
import { $createHeadingNode, $createQuoteNode, $isHeadingNode } from "@lexical/rich-text";
import { $isCodeNode, getDefaultCodeLanguage, getCodeLanguages, $createCodeNode } from "@lexical/code";
import { Icon } from "@mui/material";
import FloatingLinkEditor from "./customLink/FloatingLinkEditor";
import { TOGGLE_CUSTOM_LINK_NODE_COMMAND, $isCustomLinkNode } from "./customLink/CustomLinkNode";
import { $createImageNode } from "./image/ImageNode";
import { Locale } from "../../../../helpers/Locale";

const GalleryModal = lazy(() => import("../../../../components/gallery/GalleryModal").then(m => ({ default: m.GalleryModal })));

const LowPriority = 1;

const supportedBlockTypes = new Set([
  "paragraph", "quote", "code", "h1", "h2", "h3", "h4", "ul", "ol"
]);

const getBlockTypeNames = (): any => ({
  code: Locale.label("htmlEditor.codeBlock", "Code Block"),
  h1: Locale.label("markdownEditor.largeHeading", "Large Heading"),
  h2: Locale.label("markdownEditor.smallHeading", "Small Heading"),
  h3: Locale.label("htmlEditor.heading", "Heading"),
  h4: Locale.label("htmlEditor.heading", "Heading"),
  h5: Locale.label("htmlEditor.heading", "Heading"),
  ol: Locale.label("htmlEditor.numberedList", "Numbered List"),
  paragraph: Locale.label("htmlEditor.normal", "Normal"),
  quote: Locale.label("htmlEditor.quote", "Quote"),
  ul: Locale.label("htmlEditor.bulletedList", "Bulleted List")
});

function Divider() {
  return <div className="divider" />;
}

/*
function positionEditorElement(editor: any, rect: any) {
  if (rect === null) {
    editor.style.opacity = "0";
    editor.style.top = "-1000px";
    editor.style.left = "-1000px";
  } else {
    editor.style.opacity = "1";
    editor.style.top = `${rect.top + rect.height + window.pageYOffset + 10}px`;
    editor.style.left = `${rect.left + window.pageXOffset - editor.offsetWidth / 2 + rect.width / 2}px`;
  }
}
*/

function Select({ onChange, className, options, value }: { onChange: any, className: any, options: any, value: any }) {
  return (
    <select className={className} onChange={onChange} value={value}>
      <option hidden={true} value="" />
      {options.map((option: any) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

export function getSelectedNode(selection: any) {
  const anchor = selection.anchor;
  const focus = selection.focus;
  const anchorNode = selection.anchor.getNode();
  const focusNode = selection.focus.getNode();
  if (anchorNode === focusNode) {
    return anchorNode;
  }
  const isBackward = selection.isBackward();
  if (isBackward) {
    return $isAtNodeEnd(focus) ? anchorNode : focusNode;
  } else {
    return $isAtNodeEnd(anchor) ? focusNode : anchorNode;
  }
}

function BlockOptionsDropdownList({ editor, blockType, toolbarRef, setShowBlockOptionsDropDown }: { editor: any, blockType: any, toolbarRef: any, setShowBlockOptionsDropDown: any }) {
  const dropDownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const toolbar = toolbarRef.current;
    const dropDown = dropDownRef.current;

    if (toolbar !== null && dropDown !== null) {
      const { top, left } = toolbar.getBoundingClientRect();
      dropDown.style.top = `${top + 40}px`;
      dropDown.style.left = `${left}px`;
    }
  }, [dropDownRef, toolbarRef]);

  useEffect(() => {
    const dropDown = dropDownRef.current;
    const toolbar = toolbarRef.current;

    if (dropDown !== null && toolbar !== null) {
      const handle = (event: any) => {
        const target = event.target;

        if (!dropDown.contains(target) && !toolbar.contains(target)) {
          setShowBlockOptionsDropDown(false);
        }
      };
      document.addEventListener("click", handle);

      return () => {
        document.removeEventListener("click", handle);
      };
    }
  }, [dropDownRef, setShowBlockOptionsDropDown, toolbarRef]);

  const formatParagraph = () => {
    if (blockType !== "paragraph") {
      editor.update(() => {
        const selection = $getSelection();

        if ($isRangeSelection(selection)) {
          $wrapNodes(selection, () => $createParagraphNode());
        }
      });
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatLargeHeading = () => {
    if (blockType !== "h1") {
      editor.update(() => {
        const selection = $getSelection();

        if ($isRangeSelection(selection)) {
          $wrapNodes(selection, () => $createHeadingNode("h1"));
        }
      });
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatSmallHeading = () => {
    if (blockType !== "h2") {
      editor.update(() => {
        const selection = $getSelection();

        if ($isRangeSelection(selection)) {
          $wrapNodes(selection, () => $createHeadingNode("h2"));
        }
      });
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatHeading3 = () => {
    if (blockType !== "h3") {
      editor.update(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) { $wrapNodes(selection, () => $createHeadingNode("h3")); }
      });
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatHeading4 = () => {
    if (blockType !== "h4") {
      editor.update(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) { $wrapNodes(selection, () => $createHeadingNode("h4")); }
      });
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatBulletList = () => {
    if (blockType !== "ul") {
      editor.dispatchCommand(INSERT_UNORDERED_LIST_COMMAND);
    } else {
      editor.dispatchCommand(REMOVE_LIST_COMMAND);
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatNumberedList = () => {
    if (blockType !== "ol") {
      editor.dispatchCommand(INSERT_ORDERED_LIST_COMMAND);
    } else {
      editor.dispatchCommand(REMOVE_LIST_COMMAND);
    }
    setShowBlockOptionsDropDown(false);
  };

  const formatQuote = () => {
    editor.update(() => {
      const selection = $getSelection();
      if ($isRangeSelection(selection)) {
        if (blockType === "quote") {
          $wrapNodes(selection, () => $createParagraphNode());
        } else {
          $wrapNodes(selection, () => $createQuoteNode());
        }
      }
    });
    setShowBlockOptionsDropDown(false);
  };

  const formatCodeBlock = () => {
    if (blockType !== "code") {
      editor.update(() => {
        const selection = $getSelection();
        if ($isRangeSelection(selection)) { $wrapNodes(selection, () => $createCodeNode()); }
      });
    }
    setShowBlockOptionsDropDown(false);
  };

  return (
    <div className="dropdown" ref={dropDownRef}>
      <button className="item" onClick={formatParagraph}>
        <span className="icon paragraph" />
        <span className="text">{Locale.label("htmlEditor.normal", "Normal")}</span>
        {blockType === "paragraph" && <span className="active" />}
      </button>
      <button className="item" onClick={formatLargeHeading}>
        <span className="icon large-heading" />
        <span className="text">{Locale.label("markdownEditor.largeHeading", "Large Heading")}</span>
        {blockType === "h1" && <span className="active" />}
      </button>
      <button className="item" onClick={formatSmallHeading}>
        <span className="icon small-heading" />
        <span className="text">{Locale.label("markdownEditor.smallHeading", "Small Heading")}</span>
        {blockType === "h2" && <span className="active" />}
      </button>
      <button className="item" onClick={formatHeading3}>
        <span className="icon h3" />
        <span className="text">{Locale.label("htmlEditor.heading3", "Heading 3")}</span>
        {blockType === "h3" && <span className="active" />}
      </button>
      <button className="item" onClick={formatHeading4}>
        <span className="icon h4" />
        <span className="text">{Locale.label("htmlEditor.heading4", "Heading 4")}</span>
        {blockType === "h4" && <span className="active" />}
      </button>
      <button className="item" onClick={formatBulletList}>
        <span className="icon bullet-list" />
        <span className="text">{Locale.label("htmlEditor.bulletList", "Bullet List")}</span>
        {blockType === "ul" && <span className="active" />}
      </button>
      <button className="item" onClick={formatNumberedList}>
        <span className="icon numbered-list" />
        <span className="text">{Locale.label("htmlEditor.numberedList", "Numbered List")}</span>
        {blockType === "ol" && <span className="active" />}
      </button>
      <button className="item" onClick={formatQuote}>
        <span className="icon quote" />
        <span className="text">{Locale.label("htmlEditor.quote", "Quote")}</span>
        {blockType === "quote" && <span className="active" />}
      </button>
      <button className="item" onClick={formatCodeBlock}>
        <span className="icon code" />
        <span className="text">{Locale.label("htmlEditor.code", "Code")}</span>
        {blockType === "code" && <span className="active" />}
      </button>
    </div>
  );
}

interface Props {
  goFullScreen: () => void
}

export function ToolbarPlugin(props: Props) {
  const [editor] = useLexicalComposerContext();
  const toolbarRef = useRef(null);
  const [blockType, setBlockType] = useState("paragraph");
  const [selectedElementKey, setSelectedElementKey] = useState<string | null>(null);
  const [showBlockOptionsDropDown, setShowBlockOptionsDropDown] = useState(false);
  const [showGallery, setShowGallery] = useState(false);
  const [codeLanguage, setCodeLanguage] = useState("");
  const [isLink, setIsLink] = useState(false);
  const [isBold, setIsBold] = useState(false);
  const [isItalic, setIsItalic] = useState(false);
  const [isUnderline, setIsUnderline] = useState(false);
  const [isCode, setIsCode] = useState(false);
  //const [isStrikethrough, setIsStrikethrough] = useState(false);
  const [linkUrl, setLinkUrl] = useState<string>("https://");
  const [targetAttribute, setTargetAttribute] = useState<string>("_self");
  const [classNamesList, setClassNamesList] = useState<Array<string>>(["primary"]);

  const updateToolbar = useCallback(() => {
    const selection = $getSelection();
    if ($isRangeSelection(selection)) {
      const anchorNode = selection.anchor.getNode();
      const element = anchorNode.getKey() === "root" ? anchorNode : anchorNode.getTopLevelElementOrThrow();
      const elementKey = element.getKey();
      const elementDOM = editor.getElementByKey(elementKey);
      if (elementDOM !== null) {
        setSelectedElementKey(elementKey);
        if ($isListNode(element)) {
          const parentList = $getNearestNodeOfType(anchorNode, ListNode);
          const type = parentList ? parentList.getTag() : element.getTag();
          setBlockType(type);
        } else {
          const type = $isHeadingNode(element) ? element.getTag() : element.getType();
          setBlockType(type);
          if ($isCodeNode(element)) {
            setCodeLanguage(element.getLanguage() || getDefaultCodeLanguage());
          }
        }
      }
      setIsBold(selection.hasFormat("bold"));
      setIsItalic(selection.hasFormat("italic"));
      setIsUnderline(selection.hasFormat("underline"));
      setIsCode(selection.hasFormat("code"));
      //setIsStrikethrough(selection.hasFormat("strikethrough"));

      const node = getSelectedNode(selection);
      const parent = node.getParent();
      if ($isCustomLinkNode(parent) || $isCustomLinkNode(node)) {
        setIsLink(true);
      } else {
        setIsLink(false);
      }
    }
  }, [editor]);

  useEffect(() =>
    mergeRegister(
      editor.registerUpdateListener(({ editorState }) => {
        editorState.read(() => {
          updateToolbar();
        });
      }),
      editor.registerCommand(
        SELECTION_CHANGE_COMMAND,
        (_payload, newEditor) => {
          updateToolbar();
          return false;
        },
        LowPriority
      )
    ), [editor, updateToolbar]);

  const codeLanguges = useMemo(() => getCodeLanguages(), []);
  const onCodeLanguageSelect = useCallback(
    (e: any) => {
      editor.update(() => {
        if (selectedElementKey !== null) {
          const node = $getNodeByKey(selectedElementKey);
          if ($isCodeNode(node)) {
            node.setLanguage(e.target.value);
          }
        }
      });
    },
    [editor, selectedElementKey]
  );

  const insertLink = useCallback(() => {
    editor.dispatchCommand(TOGGLE_CUSTOM_LINK_NODE_COMMAND, {
      url: linkUrl,
      classNames: classNamesList,
      target: targetAttribute
    });
  }, [editor, isLink]);

  const editorEl = (typeof window !== "undefined") && window.document.getElementById("elementEditDialog");
  const portalKey = editorEl ? editorEl : document.body;

  return (
    <div className="toolbar" ref={toolbarRef}>
      {supportedBlockTypes.has(blockType) && (
        <>
          <button
            className="toolbar-item block-controls"
            onClick={() => setShowBlockOptionsDropDown(!showBlockOptionsDropDown)}
            aria-label={Locale.label("markdownEditor.formattingOptions", "Formatting Options")}
          >
            <span className={"icon block-type " + blockType} />
            <span className="text">{
              getBlockTypeNames()[blockType]
            }</span>
            <i className="chevron-down" />
          </button>
          {showBlockOptionsDropDown
            && createPortal(
              <BlockOptionsDropdownList
                editor={editor}
                blockType={blockType}
                toolbarRef={toolbarRef}
                setShowBlockOptionsDropDown={setShowBlockOptionsDropDown}
              />,
              portalKey
            )}
          <Divider />
        </>
      )}
      {blockType === "code"
        ? (<>
          <Select className="toolbar-item code-language" onChange={onCodeLanguageSelect} options={codeLanguges} value={codeLanguage} />
          <i className="chevron-down inside" />
        </>)
        : (<>
          <button onClick={() => { editor.dispatchCommand(FORMAT_TEXT_COMMAND, "bold"); }} className={"toolbar-item spaced " + (isBold ? "active" : "")} aria-label={Locale.label("markdownEditor.formatBold", "Format Bold")}>
            <i className="format bold" />
          </button>
          <button onClick={() => { editor.dispatchCommand(FORMAT_TEXT_COMMAND, "italic"); }} className={"toolbar-item spaced " + (isItalic ? "active" : "")} aria-label={Locale.label("markdownEditor.formatItalics", "Format Italics")}>
            <i className="format italic" />
          </button>
          <button onClick={() => { editor.dispatchCommand(FORMAT_TEXT_COMMAND, "underline"); }} className={"toolbar-item spaced " + (isUnderline ? "active" : "")} aria-label={Locale.label("markdownEditor.formatUnderline", "Format Underline")}>
            <i className="format underline" />
          </button>
          <button onClick={insertLink} className={"toolbar-item spaced " + (isLink ? "active" : "")} aria-label={Locale.label("htmlEditor.insertLink", "Insert Link")}>
            <i className="format link" />
          </button>
          <button onClick={() => { setShowGallery(true); }} className={"toolbar-item spaced"} aria-label={Locale.label("markdownEditor.insertImage", "Insert Image")}>
            <Icon sx={{ fontSize: 18, opacity: 0.6 }}>image</Icon>
          </button>
          <button onClick={() => { editor.dispatchCommand(FORMAT_TEXT_COMMAND, "code"); }} className={"toolbar-item spaced " + (isCode ? "active" : "")} aria-label={Locale.label("markdownEditor.formatCode", "Format Code")}>
            <i className="format code" />
          </button>
          {isLink && createPortal(<FloatingLinkEditor selectedElementKey={selectedElementKey} linkUrl={linkUrl} setLinkUrl={setLinkUrl} classNamesList={classNamesList} setClassNamesList={setClassNamesList} targetAttribute={targetAttribute} setTargetAttribute={setTargetAttribute} />, portalKey)}
          {showGallery && createPortal(<Suspense fallback={null}><GalleryModal aspectRatio={0} onClose={() => setShowGallery(false)} onSelect={(img) => {
            editor.update(() => {
              const imageNode = $createImageNode({ altText: "Image", src: img });
              const selection = $getSelection();
              if ($isRangeSelection(selection)) {
                selection.insertNodes([imageNode]);
              } else {
                $getRoot().selectEnd();
                const end = $getSelection();
                if ($isRangeSelection(end)) end.insertNodes([imageNode]);
                else $getRoot().append(imageNode);
              }
            });
            setShowGallery(false);
          }} /></Suspense>, portalKey)}
        </>)}
      <Divider />
      <button onClick={() => { props.goFullScreen(); }} className="toolbar-item spaced" aria-label={Locale.label("markdownEditor.fullScreen", "Full Screen")}>
        <Icon>fullscreen</Icon>
      </button>
    </div>
  );
}
