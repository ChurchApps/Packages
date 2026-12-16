import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiHelper } from "../src/ApiHelper.js";
import { UserHelper } from "../src/UserHelper.js";

test("selectChurch does not install deferred membership credentials", async () => {
  const original = ApiHelper.apiConfigs;
  const previousChurch = UserHelper.currentUserChurch;
  const previousUserChurches = UserHelper.userChurches;
  try {
    ApiHelper.apiConfigs = [{ keyName: "MembershipApi", url: "", jwt: "active-jwt", permissions: [{ contentType: "people", action: "view" }] }];
    const activeChurch = { church: { id: "active" }, jwt: "active-jwt", apis: [] } as any;
    const deferredChurch = { church: { id: "deferred" }, jwt: "", apis: [], deferred: true } as any;
    UserHelper.currentUserChurch = activeChurch;
    UserHelper.userChurches = [activeChurch, deferredChurch];
    await UserHelper.selectChurch(undefined, "deferred");
    assert.equal(UserHelper.currentUserChurch, activeChurch);
    assert.equal(ApiHelper.getConfig("MembershipApi")?.jwt, "active-jwt");
    assert.deepEqual(ApiHelper.getConfig("MembershipApi")?.permissions, [{ contentType: "people", action: "view" }]);
  } finally {
    ApiHelper.apiConfigs = original;
    UserHelper.currentUserChurch = previousChurch;
    UserHelper.userChurches = previousUserChurches;
  }
});

test("setupApiHelper replaces credentials and permissions with the selected church response", () => {
  const original = ApiHelper.apiConfigs;
  try {
    ApiHelper.apiConfigs = [{ keyName: "MembershipApi", url: "", jwt: "old-jwt", permissions: [{ contentType: "people", action: "edit" }] }];
    UserHelper.setupApiHelper({
      jwt: "selected-church-jwt",
      apis: [{ keyName: "MembershipApi", jwt: "fresh-membership-jwt", permissions: [{ contentType: "people", action: "view" }] }],
    } as any);
    assert.equal(ApiHelper.getConfig("MembershipApi")?.jwt, "fresh-membership-jwt");
    assert.deepEqual(ApiHelper.getConfig("MembershipApi")?.permissions, [{ contentType: "people", action: "view" }]);
  } finally {
    ApiHelper.apiConfigs = original;
  }
});
