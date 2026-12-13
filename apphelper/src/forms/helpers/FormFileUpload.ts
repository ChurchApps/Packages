import { ApiHelper, FileHelper } from "@churchapps/helpers";

// "File Upload" form questions: one PDF, JPG or PNG per question, up to 10 MB. The Api checks the same rules again and
// verifies the bytes after they land in the church's connected storage.
export const FILE_UPLOAD_TYPE = "File Upload";
export const FORM_FILE_MAX_BYTES = 10485760;
export const FORM_FILE_ACCEPT = ".pdf,.jpg,.jpeg,.png";

const MIME_BY_EXT: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

export interface FormFileUploadResult { uploadToken: string; fileName: string }

export class FormFileUpload {
  static mimeTypeFor(fileName: string): string | null {
    const ext = (fileName || "").split(".").pop()?.toLowerCase() || "";
    return (fileName || "").includes(".") ? MIME_BY_EXT[ext] || null : null;
  }

  static check(file: File): "type" | "size" | null {
    if (!this.mimeTypeFor(file?.name)) return "type";
    if (!(file.size > 0) || file.size > FORM_FILE_MAX_BYTES) return "size";
    return null;
  }

  // Asks the Api for an upload link into the church's storage, sends the file there, and returns the token the submission carries.
  // onProgress receives the percent sent so far.
  static async upload(formId: string, questionId: string, file: File, captchaPass: string, onProgress?: (percent: number) => void): Promise<FormFileUploadResult> {
    const body: Record<string, unknown> = { formId, questionId, fileName: file.name, mimeType: this.mimeTypeFor(file.name), size: file.size };
    if (captchaPass) body.captchaPass = captchaPass;
    const result = await ApiHelper.post("/formsubmissions/uploadUrl", body, "MembershipApi");
    if (!result?.upload?.url || !result.uploadToken) throw new Error(result?.error || "upload_failed");
    await FileHelper.uploadPresignedFile(result.upload, file, onProgress || (() => { }));
    return { uploadToken: result.uploadToken, fileName: result.fileName };
  }

  static isUnavailableError(e: unknown): boolean {
    return String((e as { message?: string })?.message || e || "").includes("storage_not_connected");
  }
}
