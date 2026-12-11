import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ButtonLink } from "../ButtonLink";

const render = (answers: any) => renderToStaticMarkup(<ButtonLink element={{ id: "b1", elementType: "buttonLink", answers }} />);

describe("ButtonLink", () => {
  it("renders a single button on its own when no layout options are set", () => {
    const html = render({ buttonLinkText: "Go", buttonLinkUrl: "/go" });
    expect(html.startsWith("<a")).toBe(true);
    expect(html).toContain("Go");
  });

  it("renders a second button beside the first, aligned", () => {
    const html = render({ buttonLinkText: "Explore", buttonLinkUrl: "#apps", button2Text: "Watch", button2Url: "/watch", buttonLinkAlign: "center" });
    expect(html).toContain("justify-content:center");
    expect(html).toContain("Explore");
    expect(html).toContain("Watch");
    expect(html).toContain("MuiButton-outlined");
  });

  it("ignores a second button without a link", () => {
    expect(render({ buttonLinkText: "Go", buttonLinkUrl: "/go", button2Text: "Watch" })).not.toContain("Watch");
  });
});
