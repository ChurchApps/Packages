import React, { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import MarkdownEditorInner from "../components/markdownEditor/Editor";
import HtmlEditorInner from "../components/htmlEditor/HtmlEditorInner";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const editors: [string, React.ReactElement][] = [
  ["markdown", <MarkdownEditorInner value="" onChange={() => {}} />],
  ["html", <HtmlEditorInner value="" onChange={() => {}} />]
];

describe.each(editors)("%s editor focus on load", (_name, element) => {
  let root: Root;
  let title: HTMLInputElement;
  let host: HTMLDivElement;

  beforeEach(() => {
    title = document.body.appendChild(document.createElement("input"));
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    document.body.replaceChildren();
  });

  const load = () => act(async () => {
    root.render(element);
    await new Promise((resolve) => setTimeout(resolve, 20));
  });

  it("leaves the cursor in a field someone is already using", async () => {
    title.focus();
    await load();
    expect(document.activeElement).toBe(title);
  });

  it("takes the cursor when no field is in use", async () => {
    await load();
    expect(document.activeElement).toBe(host.querySelector(".editor-input"));
  });
});
