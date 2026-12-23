import React, { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ImageEditor } from "../ImageEditor";

interface CropperProps { ref: React.RefObject<unknown>; src: string; crop: () => void; ready: () => void; }

const cropper = vi.hoisted(() => ({ image: null as string | null, props: null as unknown }));

vi.mock("cropperjs/dist/cropper.css", () => ({ default: "" }));
vi.mock("react-cropper", () => ({
  default: (props: CropperProps) => {
    cropper.props = props;
    React.useImperativeHandle(props.ref, () => ({
      cropper: {
        getImageData: () => ({ naturalWidth: 1600, naturalHeight: 900 }),
        getCanvasData: () => ({ left: 0, top: 0, width: 1600, height: 900 }),
        setCropBoxData: () => {},
        getCroppedCanvas: () => (cropper.image ? { toDataURL: () => cropper.image } : null)
      }
    }));
    return <div data-testid="cropper" data-src={props.src} />;
  }
}));

let container: HTMLDivElement;
let root: Root;
const onUpdate = vi.fn();

const show = async (photoUrl: string) => {
  await act(async () => { root.render(<ImageEditor photoUrl={photoUrl} aspectRatio={16 / 9} onUpdate={onUpdate} />); });
  await vi.waitFor(async () => { await act(async () => {}); expect(container.querySelector(`[data-src="${photoUrl}"]`)).toBeTruthy(); });
};

const updateButton = () => [...container.querySelectorAll("button")].find((b) => b.id !== "delete" && !/upload/i.test(b.textContent || ""))!;
const click = (button: HTMLButtonElement) => act(async () => { button.click(); });
const fire = (event: "crop" | "ready") => act(async () => { (cropper.props as CropperProps)[event](); });
const load = async (image: string) => { cropper.image = image; await fire("ready"); };

beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  cropper.image = null;
  onUpdate.mockClear();
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => { root.unmount(); });
  container.remove();
});

it("saves the photo when Update is clicked before the debounced crop has run", async () => {
  await show("photo.png");
  await load("crop");
  await click(updateButton());
  expect(onUpdate).toHaveBeenCalledWith("crop");
});

it("never sends an empty photo while the cropper is loading, and saves once it is ready", async () => {
  await show("photo.png");
  expect(updateButton().disabled).toBe(true);
  await click(updateButton());
  expect(onUpdate).not.toHaveBeenCalled();

  await load("crop");
  expect(updateButton().disabled).toBe(false);
  await click(updateButton());
  expect(onUpdate.mock.calls).toEqual([["crop"]]);
});

it("waits for the cropper again when the photo changes", async () => {
  await show("photo.png");
  await load("crop");
  cropper.image = null;
  await show("other.png");
  expect(updateButton().disabled).toBe(true);
});

it("saves the current crop, not the one from before the last move", async () => {
  await show("photo.png");
  await load("A");
  await fire("crop");
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 250)); });

  cropper.image = "B";
  await fire("crop");
  await click(updateButton());
  expect(onUpdate.mock.calls).toEqual([["B"]]);
});

it("still deletes a photo that is loading", async () => {
  await show("photo.png");
  await click(container.querySelector<HTMLButtonElement>("#delete")!);
  expect(onUpdate.mock.calls).toEqual([[""]]);
});
