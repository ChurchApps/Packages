import { ApiHelper, CheckEmailResponseInterface } from "@churchapps/helpers";

export class AccountHelper {
  // The Api answers "emailed" to sign-in and reset code requests for every address, and sends nothing when the
  // address has no account. Ask first so the member is not left waiting for a code. False when the check fails.
  static async hasNoAccount(email: string): Promise<boolean> {
    try {
      const resp: CheckEmailResponseInterface = await ApiHelper.postAnonymous("/users/checkEmail", { email }, "MembershipApi");
      return resp?.exists === false;
    } catch {
      return false;
    }
  }
}
