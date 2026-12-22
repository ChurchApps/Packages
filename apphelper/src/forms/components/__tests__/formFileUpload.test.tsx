import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { get, post, uploadPresignedFile } = vi.hoisted(() => ({ get: vi.fn(), post: vi.fn(), uploadPresignedFile: vi.fn() }));
vi.mock("@churchapps/helpers", async (orig) => {
  const actual: any = await orig();
  const ApiHelper = { ...actual.ApiHelper, get, post };
  Object.defineProperty(ApiHelper, "isAuthenticated", { get: () => true });
  return { ...actual, ApiHelper, FileHelper: { ...actual.FileHelper, uploadPresignedFile } };
});
vi.mock("react-google-recaptcha", () => ({ default: () => null }));

import { FormSubmissionEdit } from "../FormSubmissionEdit";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

describe("FormSubmissionEdit File Upload question", () => {
  let container: HTMLDivElement;
  let root: Root | null = null;
  beforeEach(() => {
    get.mockReset(); post.mockReset(); uploadPresignedFile.mockReset();
    get.mockResolvedValue([{ id: "Q1", formId: "F1", title: "Blue Card", fieldType: "File Upload", required: true }]);
    post.mockImplementation(async (path: string) => path === "/formsubmissions/uploadUrl"
      ? { upload: { url: "https://upload.dropbox", fields: {}, key: "k", method: "POST", rawBody: true }, uploadToken: "0123456789abcdef0123456789abcdef", fileName: "Blue Card.pdf" }
      : [{ id: "FS1" }]);
    uploadPresignedFile.mockResolvedValue({});
  });
  // Unmount so nothing logs after the file ends and vitest closes the worker.
  afterEach(async () => {
    if (root) await act(async () => { root!.unmount(); });
    root = null;
    container?.remove();
  });

  const render = async () => {
    container = document.createElement("div");
    document.body.appendChild(container);
    await act(async () => {
      (root = createRoot(container)).render(<FormSubmissionEdit churchId="CHU1" unRestrictedFormId="F1" addFormId="" contentType="form" contentId="F1" formSubmissionId="" showHeader={false} updatedFunction={() => { }} />);
    });
    await flush();
  };
  const pick = async (file: File) => {
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); });
    await flush();
  };
  const submit = async () => {
    const button = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Submit")!;
    await act(async () => { button.click(); });
    await flush();
  };

  it("offers a PDF, JPG or PNG picker", async () => {
    await render();
    const input = container.querySelector("input[type='file']") as HTMLInputElement;
    expect(input.accept).toBe(".pdf,.jpg,.jpeg,.png");
    expect(container.textContent).toContain("PDF, JPG or PNG, up to 10 MB.");
  });

  it("refuses other file types before upload", async () => {
    await render();
    await pick(new File(["x"], "notes.docx"));
    expect(container.textContent).toContain("Please choose a PDF, JPG or PNG file.");
    await submit();
    expect(post).not.toHaveBeenCalled();
  });

  it("uploads the chosen file, then submits its token and name", async () => {
    await render();
    const file = new File(["%PDF-1.7"], "Blue Card.pdf", { type: "application/pdf" });
    await pick(file);
    expect(container.textContent).toContain("Blue Card.pdf");
    await submit();
    expect(post.mock.calls[0][0]).toBe("/formsubmissions/uploadUrl");
    expect(post.mock.calls[0][1]).toEqual({ formId: "F1", questionId: "Q1", fileName: "Blue Card.pdf", mimeType: "application/pdf", size: file.size });
    expect(uploadPresignedFile.mock.calls[0][1]).toBe(file);
    expect(post.mock.calls[1][0]).toBe("/formsubmissions");
    expect(post.mock.calls[1][1][0].answers).toEqual([{ questionId: "Q1", value: "Blue Card.pdf", uploadToken: "0123456789abcdef0123456789abcdef" }]);
  });

  it("explains when the church has no connected storage and does not submit", async () => {
    post.mockImplementation(async () => { throw new Error("{\"error\":\"storage_not_connected\"}"); });
    await render();
    await pick(new File(["%PDF-1.7"], "Blue Card.pdf", { type: "application/pdf" }));
    await submit();
    expect(container.textContent).toContain("File uploads are not available for this form right now.");
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("logs the real reason when the upload to storage fails and does not submit", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => { });
    const reason = new Error("Network error occurred");
    uploadPresignedFile.mockRejectedValue(reason);
    await render();
    await pick(new File(["%PDF-1.7"], "Blue Card.pdf", { type: "application/pdf" }));
    await submit();
    expect(container.textContent).toContain("The file could not be uploaded. Please try again.");
    expect(logged).toHaveBeenCalledWith("Form file upload failed:", reason);
    expect(post).toHaveBeenCalledTimes(1);
    logged.mockRestore();
  });

  it("shows a progress bar under the file while it uploads, then clears it", async () => {
    let finish: (v: unknown) => void = () => { };
    uploadPresignedFile.mockImplementation((_u: unknown, _f: File, onProgress: (p: number) => void) => {
      onProgress(40);
      return new Promise((r) => { finish = r; });
    });
    await render();
    await pick(new File(["%PDF-1.7"], "Blue Card.pdf", { type: "application/pdf" }));
    expect(container.querySelector("[data-testid='file-question-progress']")).toBeNull();
    await submit();
    const bar = container.querySelector("[data-testid='file-question-progress']");
    expect(bar).not.toBeNull();
    expect(bar!.getAttribute("aria-valuenow")).toBe("40");
    expect(container.textContent).toContain("Uploading… 40%");
    expect(Array.from(container.querySelectorAll("button")).some((b) => b.textContent === "Remove")).toBe(false);
    await act(async () => { finish({}); });
    await flush();
    expect(container.querySelector("[data-testid='file-question-progress']")).toBeNull();
    expect(container.textContent).not.toContain("Uploading…");
  });

  it("shows a spinner and Submitting… on the button until the form is processed", async () => {
    let finish: (v: unknown) => void = () => { };
    uploadPresignedFile.mockImplementation(() => new Promise((r) => { finish = r; }));
    await render();
    await pick(new File(["%PDF-1.7"], "Blue Card.pdf", { type: "application/pdf" }));
    await submit();
    const busy = Array.from(container.querySelectorAll("button")).find((b) => b.textContent === "Submitting…");
    expect(busy).toBeDefined();
    expect(busy!.disabled).toBe(true);
    expect(busy!.querySelector(".MuiCircularProgress-root")).not.toBeNull();
    await act(async () => { finish({}); });
    await flush();
    expect(post.mock.calls[1][0]).toBe("/formsubmissions");
    expect(Array.from(container.querySelectorAll("button")).some((b) => b.textContent === "Submitting…")).toBe(false);
  });

  it("shows Submitting… on the one-question-at-a-time Submit button", async () => {
    let finish: (v: unknown) => void = () => { };
    uploadPresignedFile.mockImplementation(() => new Promise((r) => { finish = r; }));
    container = document.createElement("div");
    document.body.appendChild(container);
    await act(async () => {
      (root = createRoot(container)).render(<FormSubmissionEdit churchId="CHU1" unRestrictedFormId="F1" addFormId="" contentType="form" contentId="F1" formSubmissionId="" showHeader={false} displayMode="conversational" updatedFunction={() => { }} />);
    });
    await flush();
    await pick(new File(["%PDF-1.7"], "Blue Card.pdf", { type: "application/pdf" }));
    const button = container.querySelector("[data-testid='conversational-continue']") as HTMLButtonElement;
    expect(button.textContent).toBe("Submit");
    await act(async () => { button.click(); });
    await flush();
    const busy = container.querySelector("[data-testid='conversational-continue']") as HTMLButtonElement;
    expect(busy.textContent).toBe("Submitting…");
    expect(busy.disabled).toBe(true);
    expect(busy.querySelector(".MuiCircularProgress-root")).not.toBeNull();
    await act(async () => { finish({}); });
    await flush();
  });
});
