// What the visual editor's nodes can hold. Anything else is lost when HTML is imported.
const INLINE_TAGS = new Set("A SPAN B STRONG I EM U S CODE MARK SUB SUP".split(" "));
const BLOCK_TAGS = new Set("P DIV H1 H2 H3 H4 H5 H6 BLOCKQUOTE UL OL LI PRE HR BR".split(" "));
const BLOCK_STYLES = new Set(["text-align", "padding-inline-start", "white-space"]);
const TEXT_STYLES = new Set(["color", "background-color", "font-size", "font-family", "font-weight", "font-style", "vertical-align"]);
const DESIGN_ATTRIBUTES = ["align", "bgcolor", "background"];

const styleEntries = (element: HTMLElement) => Array.from(element.style)
  .map(name => ({ name, value: element.style.getPropertyValue(name) }))
  .filter(({ value }) => value && value !== "initial");

const isEditableElement = (element: HTMLElement) => {
  const inline = INLINE_TAGS.has(element.tagName);
  if (!inline && !BLOCK_TAGS.has(element.tagName)) return false;
  if (DESIGN_ATTRIBUTES.some(name => element.hasAttribute(name))) return false;
  return styleEntries(element).every(({ name }) => (inline
    ? TEXT_STYLES.has(name) || name === "white-space" || name.startsWith("text-decoration")
    : BLOCK_STYLES.has(name)));
};

/** True when the visual editor would drop part of this HTML (tables, images, block colors, spacing...). */
export function isCustomHtml(html: string): boolean {
  if (!html) return false;
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (doc.head.querySelector("style, link")) return true;
  if (doc.body.hasAttribute("style") || doc.body.hasAttribute("bgcolor")) return true;
  return Array.from(doc.body.querySelectorAll<HTMLElement>("*")).some(element => !isEditableElement(element));
}

/** The text styles the editor has no format for; bold, italic, sub and sup become Lexical formats instead. */
export function getTextStyle(element: HTMLElement): string {
  const isFormat = (name: string, value: string) => (name === "font-weight" && (value === "bold" || value === "700"))
    || (name === "font-style" && value === "italic")
    || (name === "vertical-align" && (value === "sub" || value === "super"));
  const kept = styleEntries(element).filter(({ name, value }) => TEXT_STYLES.has(name) && !isFormat(name, value));
  if (element.style.textDecoration.startsWith("none")) kept.push({ name: "text-decoration", value: "none" });
  return kept.map(({ name, value }) => `${name}: ${value};`).join(" ");
}
