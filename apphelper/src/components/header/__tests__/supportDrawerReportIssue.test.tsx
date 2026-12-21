import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";
import { SupportDrawer } from "../SupportDrawer";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const openDrawer = async () => {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<SupportDrawer appName="B1Admin" />); });
  const helpButton = container.querySelector("[data-testid='support-help-button']") as HTMLElement;
  await act(async () => { helpButton.click(); });
  return root;
};

describe("Help panel Report an Issue button", () => {
  afterEach(() => { document.body.innerHTML = ""; });

  it("links to the ChurchAppsSupport issues log in a new tab", async () => {
    const root = await openDrawer();
    const link = document.body.querySelector("[data-testid='support-report-issue-button']") as HTMLAnchorElement;
    expect(link).not.toBeNull();
    expect(link.getAttribute("href")).toBe("https://github.com/ChurchApps/ChurchAppsSupport/issues");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
    expect(link.textContent).toContain("Report an Issue");
    act(() => root.unmount());
  });

  it("keeps the Support and Forum buttons", async () => {
    const root = await openDrawer();
    expect(document.body.querySelector("a[href='mailto:support@churchapps.org']")?.textContent).toContain("Support");
    expect(document.body.querySelector("a[href='https://github.com/orgs/ChurchApps/discussions']")?.textContent).toContain("Forum");
    act(() => root.unmount());
  });
});
