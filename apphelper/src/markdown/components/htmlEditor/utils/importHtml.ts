import { $generateNodesFromDOM } from "@lexical/html";
import { $getRoot, $insertNodes, $isTextNode, TextNode, type DOMConversionMap, type LexicalEditor } from "lexical";
import { getTextStyle } from "./customHtml";

const STYLED_TEXT = "data-styled-text";

/** Lets importHtml's marked spans keep their text styles. Pasted content has no marker and is unaffected. */
export const styledTextImport: DOMConversionMap = {
  span: (span: HTMLElement) => {
    if (!span.hasAttribute(STYLED_TEXT)) return null;
    return {
      priority: 4,
      conversion: (element: HTMLElement) => {
        const base = TextNode.importDOM()?.span?.(element)?.conversion(element);
        return {
          node: null,
          forChild: (child, parent) => {
            const node = base?.forChild ? base.forChild(child, parent) : child;
            if ($isTextNode(node)) node.setStyle(getTextStyle(element));
            return node;
          }
        };
      }
    };
  }
};

// Lexical applies only the innermost span to a text node, so nested styles are first merged into one span per text.
const mergeTextStyles = (doc: Document) => {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  while (walker.nextNode()) texts.push(walker.currentNode as Text);

  const inlineSelector = "a, span, b, strong, i, em, u, s, code, mark, sub, sup";
  texts.forEach(text => {
    const styles: string[] = [];
    for (let el = text.parentElement; el?.matches(inlineSelector); el = el.parentElement) {
      if (el.getAttribute("style")) styles.unshift(el.style.cssText);
    }
    if (styles.length === 0) return;
    const span = doc.createElement("span");
    span.setAttribute(STYLED_TEXT, "");
    span.style.cssText = styles.join(";");
    text.replaceWith(span);
    span.appendChild(text);
  });
};

/** Replaces the editor's content with the given HTML. Call inside editor.update(). */
export function $importHtml(editor: LexicalEditor, html: string) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  mergeTextStyles(doc);
  const nodes = $generateNodesFromDOM(editor, doc);
  // Unparseable source leaves the content alone, but emptied source clears it.
  if (nodes.length === 0 && html.trim()) return;
  $getRoot().clear();
  $insertNodes(nodes);
}
