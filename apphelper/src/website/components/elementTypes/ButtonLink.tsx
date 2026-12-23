import { Button, Icon } from "@mui/material";
import { ElementInterface } from "../../helpers";
import { Locale } from "../../../helpers/Locale";

interface Props {
  element: ElementInterface;
}

const SHAPE_RADIUS: Record<string, string | number> = { square: 0, rounded: 8, pill: 999 };
const ALIGN: Record<string, string> = { left: "flex-start", center: "center", right: "flex-end" };

export function ButtonLink({ element }: Props) {
  const a = element.answers || {};
  const shape = SHAPE_RADIUS[a.buttonLinkShape];
  const sx = shape !== undefined ? { borderRadius: shape + (typeof shape === "number" ? "px" : "") } : undefined;
  const hasSecond = !!(a.button2Text && a.button2Url);
  const fullWidth = a.fullWidth === "true";

  const renderButton = (key: string, text: string, url: string, variant: string, external: boolean, icon?: string) => (
    <Button
      key={key}
      href={url}
      variant={(variant || "contained") as "contained" | "outlined" | "text"}
      color={a.buttonLinkColor}
      target={external ? "_blank" : "_self"}
      fullWidth={fullWidth && !hasSecond}
      startIcon={icon ? <Icon>{icon}</Icon> : undefined}
      sx={sx}
      id={key === "primary" ? "el-" + element.id : undefined}
      data-testid={key === "primary" ? `button-link-${element.id}` : `button-link-2-${element.id}`}
      aria-label={text || Locale.label("websiteElement.button.label", "Button link")}
    >
      {text}
    </Button>
  );

  const primary = renderButton("primary", a.buttonLinkText, a.buttonLinkUrl, a.buttonLinkVariant, a.external === "true", a.buttonLinkIcon);
  const align = ALIGN[a.buttonLinkAlign];
  if (!hasSecond && !align) return primary;

  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 12, justifyContent: align || "flex-start" }}>
      {primary}
      {hasSecond && renderButton("secondary", a.button2Text, a.button2Url, a.button2Variant || "outlined", a.button2External === "true", a.button2Icon)}
    </div>
  );
}
