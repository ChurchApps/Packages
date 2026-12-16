import { ApiHelper } from "./ApiHelper.js";
import { UserInterface, UserContextInterface, IApiPermission, PersonInterface, LoginUserChurchInterface } from "./interfaces/index.js";

export class UserHelper {
  static currentUserChurch: LoginUserChurchInterface;
  static userChurches: LoginUserChurchInterface[];
  static user: UserInterface;
  static churchChanged: boolean = false;
  static person: PersonInterface;

  static selectChurch = async (context?: UserContextInterface, churchId?: string, keyName?: string) => {
    let userChurch = null;

    if (!UserHelper.userChurches || !Array.isArray(UserHelper.userChurches)) {
      if (context?.userChurches && Array.isArray(context.userChurches)) UserHelper.userChurches = context.userChurches;
      else return;
    }

    if (churchId) {
      UserHelper.userChurches.forEach(uc => {
        if (uc.church.id === churchId) userChurch = uc;
      });
    } else if (keyName) UserHelper.userChurches.forEach(uc => { if (uc.church.subDomain === keyName) userChurch = uc; });
    else userChurch = UserHelper.userChurches[0];
    // Deferred memberships carry public church metadata without credentials.
    // They must never replace the active credentials or permission set.
    if (!userChurch || userChurch.deferred || !userChurch.jwt) return;
    else {
      UserHelper.currentUserChurch = userChurch;
      UserHelper.setupApiHelper(UserHelper.currentUserChurch);
      // TODO - remove context code from here and perform the logic in the component itself.
      if (context) {
        if (context.userChurch !== null) UserHelper.churchChanged = true;
        context.setUserChurch(UserHelper.currentUserChurch);
        if (UserHelper.user && context.setUser) context.setUser(UserHelper.user);
        if (UserHelper.person && context.setPerson) context.setPerson(UserHelper.person);
      }
    }
  };

  static setupApiHelper(userChurch: LoginUserChurchInterface) {
    ApiHelper.setDefaultPermissions(userChurch.jwt);
    userChurch.apis.forEach(api => { ApiHelper.setPermissions(api.keyName || "", api.jwt, api.permissions); });
  }

  static setupApiHelperNoChurch(user: LoginUserChurchInterface) {
    ApiHelper.setDefaultPermissions(user.jwt);
  }

  static checkAccess({ api, contentType, action }: IApiPermission): boolean {
    const config = ApiHelper.getConfig(api);
    if (!config) return false;
    const permissions = config.permissions;

    let result = false;
    if (permissions !== undefined) {
      permissions.forEach(element => {
        if (element.contentType === contentType && element.action === action) result = true;
      });
    }
    return result;
  }

  static createAppUrl(appUrl: string, returnUrl: string) {
    const config = ApiHelper.getConfig("MembershipApi");
    const jwt = config?.jwt || "";

    return `${appUrl}/login/?jwt=${jwt}&returnUrl=${returnUrl}`;
  }
}
