import React, { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { ImageEditor } from "../ImageEditor";

vi.mock("cropperjs/dist/cropper.css", () => ({ default: "" }));
vi.mock("react-cropper", () => ({
  default: ({ ref }: { ref: React.RefObject<unknown> }) => {
    React.useImperativeHandle(ref, () => ({
      cropper: {
        getImageData: () => ({ naturalWidth: 1600, naturalHeight: 900 }),
        getCroppedCanvas: () => ({ toDataURL: () => "data:image/png;base64,crop" })
      }
    }));
    return <div data-testid="cropper" />;
  }
}));

it("saves the photo when Update is clicked before the debounced crop has run", async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  const onUpdate = vi.fn();
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  await act(async () => { root.render(<ImageEditor photoUrl="photo.png" aspectRatio={16 / 9} onUpdate={onUpdate} hideDelete />); });
  await vi.waitFor(async () => { await act(async () => {}); expect(container.querySelector("[data-testid=cropper]")).toBeTruthy(); });

  const update = [...container.querySelectorAll("button")].find((b) => !/upload/i.test(b.textContent || ""));
  await act(async () => { update!.click(); });
  expect(onUpdate).toHaveBeenCalledWith("data:image/png;base64,crop");
  await act(async () => { root.unmount(); });
});
