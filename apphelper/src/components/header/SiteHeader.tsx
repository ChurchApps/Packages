import React from "react";
import { AppBar, Link, Toolbar } from "@mui/material";
import { styled } from "@mui/material/styles";
import { UserMenu } from "../wrapper/UserMenu";
import { PersonHelper } from "@churchapps/helpers";
import { PrimaryMenu } from "./PrimaryMenu";
import { SecondaryMenu } from "./SecondaryMenu";
import { SecondaryMenuAlt } from "./SecondaryMenuAlt";
import { SupportDrawer } from "./SupportDrawer";
import { getSupportArticles } from "./getSupportArticles";
import { UserContextInterface } from "@churchapps/helpers";
import { NotificationService } from "../../helpers/NotificationService";
import { Locale } from "../../helpers/Locale";

type Props = {
  primaryMenuLabel: string;
  primaryMenuItems:{ url: string, icon:string, label: string }[];
  secondaryMenuLabel: string;
  secondaryMenuItems:{ url: string, label: string }[];
  context: UserContextInterface;
  appName: string;
  onNavigate: (url: string) => void;
  /** Extra controls for the user dropdown (e.g. a theme picker); see UserMenu `extras`. */
  userMenuExtras?: React.ReactNode;
}

export const SiteHeader = React.memo((props:Props) => {
  // Initialize NotificationService without subscribing to count changes to prevent re-renders
  React.useEffect(() => {
    const initializeNotifications = async () => {
      if (props.context?.person?.id && props.context?.userChurch?.church?.id) {
        const service = NotificationService.getInstance();
        await service.initialize(props.context);
      }
    };

    initializeNotifications();
  }, [props.context?.person?.id, props.context?.userChurch?.church?.id]);

  const refresh = React.useCallback(async () => {
    await NotificationService.getInstance().refresh();
  }, []);

  // Memoize userName to prevent recreation
  const userName = React.useMemo(() => {
    if (props.context?.user) {
      return `${props.context.user.firstName} ${props.context.user.lastName}`;
    }
    return "";
  }, [props.context?.user?.firstName, props.context?.user?.lastName]);

  // Memoize profilePicture URL
  const profilePicture = React.useMemo(() => {
    return PersonHelper.getPhotoUrl(props.context?.person);
  }, [props.context?.person]);

  // Create a stable context object to prevent UserMenu recreation
  const stableContext = React.useMemo(() => {

    if (!props.context) return undefined;

    return {
      user: props.context.user,
      person: props.context.person,
      userChurch: props.context.userChurch,
      userChurches: props.context.userChurches,
      setUser: props.context.setUser,
      setPerson: props.context.setPerson,
      setUserChurch: props.context.setUserChurch,
      setUserChurches: props.context.setUserChurches
    };
  }, [
    props.context?.user?.id,
    props.context?.user?.firstName,
    props.context?.user?.lastName,
    props.context?.person?.id,
    props.context?.userChurch?.church?.id,
    props.context?.userChurches,
    props.context?.setUser,
    props.context?.setPerson,
    props.context?.setUserChurch,
    props.context?.setUserChurches
  ]);

  const CustomAppBar = styled(AppBar)(
    ({ theme }) => ({
      zIndex: theme.zIndex.drawer + 1,
      backgroundColor: "var(--c1d5, #09245F)",
      boxShadow: "none",
      borderBottom: "none",
      transition: theme.transitions.create(["width", "margin"], {
        easing: theme.transitions.easing.sharp,
        duration: theme.transitions.duration.leavingScreen
      }),
      "& .MuiIcon-root": { color: "#FFFFFF" }
    })
  );

  /*<Typography variant="h6" noWrap>{UserHelper.currentUserChurch?.church?.name || ""}</Typography>*/
  return (<>
    <div id="site-header" style={{
      "--c1": "#1565C0",
      "--c1d1": "#1358AD",
      "--c1d2": "#114A99",
      "--c1l2": "#568BDA",
      backgroundColor: "var(--c1d5, #09245F)",
      color: "#FFF"
    } as React.CSSProperties}>
      <CustomAppBar id="site-app-bar" position="absolute" elevation={0}>
        <Toolbar id="site-toolbar" sx={{ pr: "24px", backgroundColor: "var(--c1d5, #09245F)", minHeight: "64px !important" }}>
          <PrimaryMenu label={props.primaryMenuLabel} menuItems={props.primaryMenuItems} onNavigate={props.onNavigate} />
          <SecondaryMenu label={props.secondaryMenuLabel} menuItems={props.secondaryMenuItems} onNavigate={props.onNavigate} />
          <div id="secondary-menu-container" style={{ flex: 1 }}>
            <SecondaryMenuAlt label={props.secondaryMenuLabel} menuItems={props.secondaryMenuItems} onNavigate={props.onNavigate} />
          </div>
          {props.context?.user?.id && (
            <UserMenu
              key="user-menu-stable"
              profilePicture={profilePicture}
              userName={userName}
              context={stableContext as UserContextInterface}
              appName={props.appName}
              loadCounts={refresh}
              notificationCounts={{ notificationCount: 0, pmCount: 0 }}
              onNavigate={props.onNavigate}
              extras={props.userMenuExtras}
            />
          )}
          {!props.context?.user?.id && <Link id="login-link" href="/login" color="inherit" style={{ textDecoration: "none" }}>{Locale.label("login.login", "Login")}</Link>}
          <SupportDrawer appName={props.appName} relatedArticles={getSupportArticles({ appName: props.appName, primaryMenuLabel: props.primaryMenuLabel, secondaryMenuLabel: props.secondaryMenuLabel })} />
        </Toolbar>
      </CustomAppBar>
      <div id="app-bar-spacer" style={{ height: "64px" }}></div>
    </div>
  </>
  );
}, (prevProps, nextProps) => {
  // Custom comparison to prevent unnecessary re-renders

  if (prevProps.primaryMenuLabel !== nextProps.primaryMenuLabel ||
      prevProps.secondaryMenuLabel !== nextProps.secondaryMenuLabel ||
      prevProps.appName !== nextProps.appName) {
    return false;
  }

  if (prevProps.primaryMenuItems?.length !== nextProps.primaryMenuItems?.length ||
      prevProps.secondaryMenuItems?.length !== nextProps.secondaryMenuItems?.length) {
    return false;
  }

  const prevUser = prevProps.context?.user;
  const nextUser = nextProps.context?.user;

  if (prevUser?.id !== nextUser?.id ||
      prevUser?.firstName !== nextUser?.firstName ||
      prevUser?.lastName !== nextUser?.lastName) {
    return false;
  }

  if (prevProps.context?.person?.id !== nextProps.context?.person?.id) {
    return false;
  }

  if (prevProps.context?.userChurch?.church?.id !== nextProps.context?.userChurch?.church?.id) {
    return false;
  }

  if (prevProps.onNavigate !== nextProps.onNavigate) {
    return false;
  }

  return true;
});

SiteHeader.displayName = "SiteHeader";
