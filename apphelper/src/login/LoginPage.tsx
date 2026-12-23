"use client";

import * as React from "react";
import { ErrorMessages, FloatingSupport, Loading } from "..";
import { LoginResponseInterface, UserContextInterface, ChurchInterface, UserInterface, LoginUserChurchInterface, PersonInterface, CheckEmailResponseInterface } from "@churchapps/helpers";
import { ApiHelper, ArrayHelper, UserHelper, CommonEnvironmentHelper } from "@churchapps/helpers";
import { AnalyticsHelper, Locale } from "./helpers";
import { useCookies, CookiesProvider } from "react-cookie";
import { Register } from "./components/Register";
import { SelectChurchModal } from "./components/SelectChurchModal";
import { Forgot } from "./components/Forgot";
import { Alert, PaperProps } from "@mui/material";
import { Login } from "./components/Login";
import { LoginSetPassword } from "./components/LoginSetPassword";
import { MfaCode } from "./components/MfaCode";
import { EmailCode } from "./components/EmailCode";
import ga4 from "react-ga4";

interface Props {
	context: UserContextInterface,
	jwt: string,
	auth: string,
	keyName?: string,
	logo?: string,
	appName?: string,
	appUrl?: string,
	returnUrl?: string,
	userRegisteredCallback?: (user: UserInterface) => Promise<void>;
	churchRegisteredCallback?: (church: ChurchInterface) => Promise<void>;
	callbackErrors?: string[];
	showLogo?: boolean;
	showFooter?: boolean;
	loginContainerCssProps?: PaperProps;
	defaultEmail?: string;
	defaultPassword?: string;
	containerStyle?: React.CSSProperties;
	handleRedirect?: (url: string, user?: UserInterface, person?: PersonInterface, userChurch?: LoginUserChurchInterface, userChurches?: LoginUserChurchInterface[]) => void; // Function to handle redirects from parent component
}

// Outlive the 2-day user jwt plus the Api's 30-day refresh window, so an expired jwt can still be traded for a new one.
const COOKIE_MAX_AGE = 32 * 24 * 60 * 60;
const isLocalPath = (url: string) => /^\/(?![/\\])/.test(url.replace(/[\t\n\r]/g, ""));

const LoginPageContent: React.FC<Props> = ({ showLogo = true, loginContainerCssProps, ...props }) => {
  const [welcomeBackName, setWelcomeBackName] = React.useState("");
  // Decide up front, as init does, whether a saved jwt will sign the user in. Drawing the
  // email/password form for even one frame on a refresh leaves Safari's password popover behind.
  const [pendingAutoLogin, setPendingAutoLogin] = React.useState(() => {
    if (props.auth) return false;
    if (typeof window === "undefined") return !!props.jwt;
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    if (hashParams.get("mfaToken")) return false;
    if (new URLSearchParams(window.location.search).get("action")) return false;
    return !!(hashParams.get("jwt") || props.jwt);
  });
  const [errors, setErrors] = React.useState<string[]>([]);
  const [cookies, setCookie] = useCookies(["jwt", "name", "email", "lastChurchId"]);
  const [showForgot, setShowForgot] = React.useState(false);
  const [emailCodeFor, setEmailCodeFor] = React.useState<string | null>(null);
  const [showRegister, setShowRegister] = React.useState(false);
  const [showSelectModal, setShowSelectModal] = React.useState(false);
  const [loginResponse, setLoginResponse] = React.useState<LoginResponseInterface | null>(null);
  const [userJwt, setUserJwt] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [registrationData, setRegistrationData] = React.useState<{
    email: string; firstName?: string; lastName?: string;
    churchId?: string; churchName?: string;
  } | null>(null);
  const [verifiedAuth, setVerifiedAuth] = React.useState<string>("");
  const [verifiedEmail, setVerifiedEmail] = React.useState<string>("");
  const [mfaToken, setMfaToken] = React.useState("");

  const loginFormRef = React.useRef<{ setSubmitting?: (value: boolean) => void } | null>(null);
  const location = typeof window !== "undefined" ? window.location : undefined;
  let selectedChurchId = "";
  let registeredChurch: ChurchInterface | null = null;
  let userJwtBackup = ""; //use state copy for storing between page updates.  This copy for instant availability.

  const cleanAppUrl = () => {
    if (!props.appUrl) return undefined;
    else {
      const index = props.appUrl.indexOf("/", 9);
      if (index === -1) return props.appUrl;
      else return props.appUrl.substring(0, index);
    }
  };

  React.useEffect(() => {
    if (props.callbackErrors && props.callbackErrors.length > 0) {
      setErrors(props.callbackErrors);
    }
  }, [props.callbackErrors]);

  const performLogout = () => {
    setCookie("jwt", "", { path: "/", maxAge: 0 });
    setCookie("name", "", { path: "/", maxAge: 0 });
    setCookie("email", "", { path: "/", maxAge: 0 });
    setCookie("lastChurchId", "", { path: "/", maxAge: 0 });
    ApiHelper.clearPermissions();
    props.context.setUser(null as any);
    props.context.setUserChurches([]);
    props.context.setUserChurch(null as any);
    props.context.setPerson(null as any);
    setErrors([Locale.label("login.loggedOut", "You have been successfully logged out.")]);

    const search = new URLSearchParams(location?.search);
    const rawReturnUrl = search.get("returnUrl") || props.returnUrl || "/";
    const returnUrl = isLocalPath(rawReturnUrl) ? rawReturnUrl : "/";

    if (props.handleRedirect) {
      props.handleRedirect(returnUrl);
    } else if (typeof window !== "undefined") {
      window.location.href = returnUrl;
    }
  };

  const init = () => {
    const search = new URLSearchParams(location?.search);
    const hashParams = typeof window !== "undefined" ? new URLSearchParams(window.location.hash.replace(/^#/, "")) : new URLSearchParams();
    const hashJwt = hashParams.get("jwt") || "";
    const hashLoginError = hashParams.get("loginError");
    const hashMfaToken = hashParams.get("mfaToken") || "";
    if (hashJwt || hashLoginError || hashMfaToken) window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (hashMfaToken) { setMfaToken(hashMfaToken); return; }

    const loginError = hashLoginError || search.get("loginError");
    if (loginError) setErrors([loginError]);
    const action = search.get("action");
    if (action === "logout") performLogout();
    else if (action === "forgot") setShowForgot(true);
    else if (action === "register") setShowRegister(true);
    else {
      const jwt = hashJwt || props.jwt;
      if (!props.auth && jwt) {
        setWelcomeBackName(cookies.name);
        login({ jwt });
        setPendingAutoLogin(true);
      } else {
        setPendingAutoLogin(false);
      }
    }
  };

  const handleLoginSuccess = async (resp: LoginResponseInterface, requestedChurchId?: string) => {
    userJwtBackup = resp.user.jwt || "";
    setUserJwt(userJwtBackup);
    ApiHelper.setDefaultPermissions(resp.user.jwt || "");
    setLoginResponse(resp);
    (resp.userChurches || []).forEach(uc => { if (!uc.apis) uc.apis = []; });
    UserHelper.userChurches = resp.userChurches || [];

    setCookie("name", `${resp.user.firstName} ${resp.user.lastName}`, { path: "/", maxAge: COOKIE_MAX_AGE });
    setCookie("email", resp.user.email, { path: "/", maxAge: COOKIE_MAX_AGE });
    UserHelper.user = resp.user;

    const search = new URLSearchParams(location?.search);
    const churchIdInParams = search.get("churchId");

    // A refresh after joining/switching still has the pre-request cookie snapshot.
    if (requestedChurchId) {
      if (!ArrayHelper.getOne(resp.userChurches, "church.id", requestedChurchId)?.jwt) throw new Error(Locale.label("login.validate.selectingChurch"));
      selectedChurchId = requestedChurchId;
      await selectChurchById();
    } else if (props.keyName) await selectChurchByKeyName();
    else if (churchIdInParams) selectChurch(churchIdInParams);
    else if (cookies.lastChurchId && ArrayHelper.getOne(resp.userChurches, "church.id", cookies.lastChurchId)) {
      const rememberedChurch = ArrayHelper.getOne(resp.userChurches, "church.id", cookies.lastChurchId);
      if (rememberedChurch?.deferred || !rememberedChurch?.jwt) await login({ jwt: userJwtBackup }, "/users/login", cookies.lastChurchId);
      else {
        selectedChurchId = cookies.lastChurchId;
        await selectChurchById();
      }
    } else setShowSelectModal(true);
  };

  const selectChurchById = async () => {
    const selected = ArrayHelper.getOne(UserHelper.userChurches, "church.id", selectedChurchId);
    if (!selected || selected.deferred || !selected.jwt) throw new Error(Locale.label("login.validate.selectingChurch"));
    await UserHelper.selectChurch(props.context, selectedChurchId, undefined);

    setCookie("lastChurchId", selectedChurchId, { path: "/", maxAge: COOKIE_MAX_AGE });

    if (registeredChurch) {
      AnalyticsHelper.logEvent("Church", "Register", UserHelper.currentUserChurch.church.name);
      // GA4 reports by action, so "Register" alone can't tell new churches from new accounts.
      AnalyticsHelper.logEvent("Church", "ChurchCreated");
      try {
        if (CommonEnvironmentHelper.GoogleAnalyticsTag && typeof (window) !== "undefined") {
          ga4.gtag("event", "conversion", { send_to: "AW-427967381/Ba2qCLrXgJoYEJWHicwB" });
        }
      } catch { /* best-effort analytics */ }
    } else AnalyticsHelper.logEvent("Church", "Select", UserHelper.currentUserChurch.church.name);

    if (props.churchRegisteredCallback && registeredChurch) {
      await props.churchRegisteredCallback(registeredChurch);
      registeredChurch = null;
      await login({ jwt: userJwt || userJwtBackup }, "/users/login", selectedChurchId);
    } else await continueLoginProcess();
  };

  const selectChurchByKeyName = async () => {
    const listedChurch = ArrayHelper.getOne(UserHelper.userChurches, "church.subDomain", props.keyName);
    if (listedChurch?.deferred) {
      await login({ jwt: UserHelper.user.jwt }, "/users/login", listedChurch.church.id);
      return;
    }
    if (!listedChurch) {
      const userChurch: LoginUserChurchInterface = await ApiHelper.post("/churches/select", { subDomain: props.keyName }, "MembershipApi");
      if (!userChurch?.church?.id || userChurch.deferred || !userChurch.jwt) throw new Error(Locale.label("login.validate.selectingChurch"));
      UserHelper.setupApiHelper(userChurch);
      setCookie("lastChurchId", userChurch.church.id, { path: "/", maxAge: COOKIE_MAX_AGE });
      //create/claim the person record and relogin
      await ApiHelper.get("/people/claim/" + userChurch.church.id, "MembershipApi");
      await login({ jwt: userJwt || userJwtBackup }, "/users/login", userChurch.church.id);
      return;
    }
    await UserHelper.selectChurch(props.context, undefined, props.keyName);
    const selectedChurch = ArrayHelper.getOne(UserHelper.userChurches, "church.subDomain", props.keyName);
    if (!selectedChurch || selectedChurch.deferred || !selectedChurch.jwt) throw new Error(Locale.label("login.validate.selectingChurch"));
    if (selectedChurch) setCookie("lastChurchId", selectedChurch.church.id, { path: "/", maxAge: COOKIE_MAX_AGE });
    await continueLoginProcess();
    return;
  };

  async function continueLoginProcess() {
    if (UserHelper.currentUserChurch) {
      // Store the user JWT (refreshable for 30 days after it expires) for session persistence, not the API JWT
      setCookie("jwt", userJwt || userJwtBackup, { path: "/", maxAge: COOKIE_MAX_AGE, secure: window.location.protocol === "https:", sameSite: "lax" });
      try {
        if (UserHelper.currentUserChurch.church.id) ApiHelper.patch(`/userChurch/${UserHelper.user.id}`, { churchId: UserHelper.currentUserChurch.church.id, appName: props.appName, lastAccessed: new Date() }, "MembershipApi");
      } catch (e) {
        console.log("Could not update user church accessed date");
      }
    }

    props.context.setUser(UserHelper.user);
    props.context.setUserChurches(UserHelper.userChurches);
    props.context.setUserChurch(UserHelper.currentUserChurch);

    let person;
    try {
      person = await ApiHelper.get(`/people/${UserHelper.currentUserChurch.person?.id}`, "MembershipApi");
      if (person) props.context.setPerson(person);
    } catch {
      person = await ApiHelper.get("/people/claim/" + UserHelper.currentUserChurch.church.id, "MembershipApi");
      props.context.setPerson(person);
    }

    const search = new URLSearchParams(location?.search);
    const rawReturnUrl = search.get("returnUrl") || props.returnUrl || "/";
    const returnUrl = isLocalPath(rawReturnUrl) ? rawReturnUrl : "/";
    if (returnUrl && typeof window !== "undefined") {
      if (props.handleRedirect) {
        props.handleRedirect(returnUrl, UserHelper.user, person, UserHelper.currentUserChurch, UserHelper.userChurches);
      } else {
        window.location.href = returnUrl;
      }
    }
  }

  async function selectChurch(churchId: string) {
    try {
      setErrors([]);
      selectedChurchId = churchId;
      setCookie("lastChurchId", churchId, { path: "/", maxAge: COOKIE_MAX_AGE });
      const entry = ArrayHelper.getOne(UserHelper.userChurches, "church.id", churchId);
      if (entry?.deferred) {
        await login({ jwt: UserHelper.user.jwt }, "/users/login", churchId);
        return;
      }
      if (!entry) {
        const userChurch: LoginUserChurchInterface = await ApiHelper.post("/churches/select", { churchId: churchId }, "MembershipApi");
        UserHelper.setupApiHelper(userChurch);

        await ApiHelper.get("/people/claim/" + churchId, "MembershipApi");
        await login({ jwt: userJwt || userJwtBackup }, "/users/login", churchId);
        return;
      }
      await UserHelper.selectChurch(props.context, churchId, undefined);
      await continueLoginProcess();
    } catch (err) {
      console.log("Error in selecting church: ", err);
      setErrors([Locale.label("login.validate.selectingChurch")]);
      loginFormRef?.current?.setSubmitting?.(false);
      return false;
    }

  }

  const handleLoginErrors = async (errors: string[], loginEmail?: string) => {
    setWelcomeBackName("");

    if (!loginEmail) {
      setErrors([Locale.label("login.validate.invalid")]);
      return;
    }

    try {
      const resp: CheckEmailResponseInterface = await ApiHelper.postAnonymous("/users/checkEmail", { email: loginEmail }, "MembershipApi");

      if (resp.exists) {
        setErrors([Locale.label("login.validate.invalid")]);
      } else {
        const regData: { email: string; firstName?: string; lastName?: string; churchId?: string; churchName?: string } = { email: loginEmail };
        if (resp.peopleMatches.length === 1) {
          const match = resp.peopleMatches[0];
          regData.firstName = match.firstName;
          regData.lastName = match.lastName;
          regData.churchId = match.churchId;
          regData.churchName = match.churchName;
        } else if (resp.peopleMatches.length > 1) {
          const match = resp.peopleMatches[0];
          regData.firstName = match.firstName;
          regData.lastName = match.lastName;
        }
        setRegistrationData(regData);
        setShowRegister(true);
        setErrors([Locale.label("login.noAccountFound")]);
      }
    } catch {
      setErrors([Locale.label("login.validate.invalid")]);
    }
  };

  const login = async (data: any, path = "/users/login", requestedChurchId?: string) => {
    setErrors([]);
    setIsSubmitting(true);
    try {
      const churchId = requestedChurchId || new URLSearchParams(location?.search).get("churchId") || (props.keyName ? undefined : cookies.lastChurchId);
      const resp: LoginResponseInterface = await ApiHelper.postAnonymous(path, { ...data, churchMode: "selected", churchId }, "MembershipApi");
      if (churchId && resp.unavailableChurchIds?.includes(churchId)) throw new Error(Locale.label("login.validate.selectingChurch"));
      setIsSubmitting(false);
      if (resp.mfaRequired) {
        setPendingAutoLogin(false);
        setWelcomeBackName("");
        setMfaToken(resp.mfaToken || "");
        return;
      }
      setMfaToken("");
      await handleLoginSuccess(resp, requestedChurchId);
    } catch (e: any) {
      setPendingAutoLogin(false);
      setWelcomeBackName("");
      if (requestedChurchId) {
        setIsSubmitting(false);
        throw e;
      }
      if (e?.message === Locale.label("login.validate.selectingChurch")) setErrors([e.message]);
      else if (data.mfaToken) setErrors([e?.message === "Too many requests" ? Locale.label("login.tooManyRequests", "Too many requests") : Locale.label("login.mfaInvalid")]);
      else if (data.code) setErrors([e?.message === "Too many requests" ? Locale.label("login.tooManyRequests", "Too many requests") : Locale.label("login.validate.emailCode")]);
      else if (!data.jwt) handleLoginErrors([e.toString()], data.email);
      setIsSubmitting(false);
    }
  };

  const getWelcomeBack = () => {
    if (welcomeBackName !== "") {
      const label = Locale.label("login.welcomeName") || "Welcome back, <b>{}</b>!";
      const parts = label.split("{}");
      const before = parts[0].replace(/<b>/g, "").replace(/<\/b>/g, "");
      const after = (parts[1] || "").replace(/<b>/g, "").replace(/<\/b>/g, "");
      return (
        <>
          <Alert severity="info">
            {before}<b>{welcomeBackName}</b>{after}
          </Alert>
          <Loading />
        </>
      );
    }
  };
  const getCheckEmail = () => { if (new URLSearchParams(location?.search).get("checkEmail") === "1") return <Alert severity="info">{Locale.label("login.registerThankYou")}</Alert>; };
  const handleRegisterCallback = () => { setShowForgot(false); setShowRegister(true); };
  const handleLoginCallback = () => { setShowForgot(false); setShowRegister(false); setRegistrationData(null); setVerifiedAuth(""); };
  const handleChurchRegistered = (church: ChurchInterface) => { registeredChurch = church; setShowRegister(false); };
  const handleCodeVerified = (authGuid: string, email?: string) => { setVerifiedAuth(authGuid); if (email) setVerifiedEmail(email); setShowForgot(false); setShowRegister(false); };

  const getInputBox = () => {
    if (mfaToken) return <MfaCode isSubmitting={isSubmitting} submit={(code) => login({ mfaToken, mfaCode: code })} cancel={() => { setMfaToken(""); setEmailCodeFor(null); setErrors([]); }} />;
    if (emailCodeFor !== null) return <EmailCode defaultEmail={emailCodeFor} isSubmitting={isSubmitting} submit={(email, code) => login({ email, code, appName: props.appName }, "/users/loginWithCode")} loginCallback={() => { setEmailCodeFor(null); setErrors([]); }} />;
    if (verifiedAuth) return (<LoginSetPassword setErrors={setErrors} setShowForgot={setShowForgot} isSubmitting={isSubmitting} auth={verifiedAuth} email={verifiedEmail} login={login} appName={props.appName || ""} appUrl={cleanAppUrl() || ""} />);
    if (showRegister) {
      return (

        <Register updateErrors={setErrors} appName={props.appName} appUrl={cleanAppUrl()} loginCallback={handleLoginCallback} userRegisteredCallback={props.userRegisteredCallback} onVerified={handleCodeVerified} defaultEmail={registrationData?.email} defaultFirstName={registrationData?.firstName} defaultLastName={registrationData?.lastName} defaultChurchId={registrationData?.churchId} defaultChurchName={registrationData?.churchName} />

      );
    } else if (showForgot) return (<Forgot registerCallback={handleRegisterCallback} loginCallback={handleLoginCallback} onVerified={handleCodeVerified} />);
    else if (props.auth) return (<LoginSetPassword setErrors={setErrors} setShowForgot={setShowForgot} isSubmitting={isSubmitting} auth={props.auth} login={login} appName={props.appName || ""} appUrl={cleanAppUrl() || ""} />);
    else return <Login setShowRegister={setShowRegister} setShowForgot={setShowForgot} setErrors={setErrors} isSubmitting={isSubmitting} login={login} mainContainerCssProps={loginContainerCssProps} defaultEmail={props.defaultEmail} defaultPassword={props.defaultPassword} showFooter={props.showFooter} onRegisterClick={(email) => { setRegistrationData({ email }); }} onEmailCodeClick={(email) => { setErrors([]); setEmailCodeFor(email); }} />;
  };

	React.useEffect(init, []); //eslint-disable-line

  const defaultContainerStyle: React.CSSProperties = {
    // 100dvh tracks the actually-visible viewport on mobile browsers, where
    // 100vh assumes the address bar is hidden and pushes content below the fold.
    minHeight: "100dvh",
    backgroundColor: "white",
    display: "flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "16px",
    // Login renders its footer bar with position:fixed, so reserve its height
    // here or it covers the bottom of the card (the register link).
    paddingBottom: "calc(16px + var(--login-footer-height, 0px))",
    position: "relative"
  };

  return (
    <div style={{ ...defaultContainerStyle, ...props.containerStyle }}>
      <ErrorMessages errors={errors} />
      {getWelcomeBack()}
      {getCheckEmail()}
      {!pendingAutoLogin && getInputBox()}
      <SelectChurchModal show={showSelectModal} userChurches={loginResponse?.userChurches} selectChurch={selectChurch} registeredChurchCallback={handleChurchRegistered} errors={errors} appName={props.appName || ""} handleRedirect={props.handleRedirect} />
      <FloatingSupport appName={props.appName} />
    </div>
  );

};

export const LoginPage: React.FC<Props> = (props) => {
  return (
    <CookiesProvider defaultSetOptions={{ path: "/" }}>
      <LoginPageContent {...props} />
    </CookiesProvider>
  );
};
