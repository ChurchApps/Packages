import type { LoginUserChurchInterface } from "@churchapps/helpers";

const order = new Intl.Collator(undefined, { sensitivity: "base", numeric: true });

/** Returns a copy sorted A to Z by church name. The original keeps its order, which UserHelper relies on. */
export const sortUserChurches = (userChurches: LoginUserChurchInterface[]) =>
  [...userChurches].sort((a, b) => order.compare(a.church.name || "", b.church.name || "") || (a.church.id || "").localeCompare(b.church.id || ""));
