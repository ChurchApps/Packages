import React, { CSSProperties } from "react";
import { ElementInterface, SectionInterface, optimizedBackgroundImage } from "../../helpers";
import { DroppableArea } from "../admin/DroppableArea";
import { Element } from "../Element";
import { ApiHelper } from "../../..";
import { Locale } from "../../../helpers/Locale";

interface Props { element: ElementInterface, churchSettings: any, textColor: string, onEdit?: (section: SectionInterface | null, element: ElementInterface) => void, onMove?: () => void }

export function BoxElement(props: Props) {

  const handleDrop = (data: any, sort: number) => {
    if (data.data) {
      const e: ElementInterface = data.data;
      e.sort = sort;
      e.parentId = props.element.id;
      ApiHelper.post("/elements", [e], "ContentApi").then(() => { if (props.onMove) props.onMove(); });
    } else {
      const e: ElementInterface = { sectionId: props.element.sectionId, elementType: data.elementType, sort, parentId: props.element.id, blockId: props.element.blockId };
      if (props.onEdit) props.onEdit(null, e);
    }
  };

  const getAddElement = (s: number) => {
    const sort = s;
    return (<DroppableArea key={"addToBox"} accept={["element", "elementBlock"]} text={Locale.label("websiteElement.box.drop", "Drop here to add to box")} onDrop={(data) => handleDrop(data, sort)} dndDeps={props.element?.elements} />);
  };

  const getElements = () => {
    const textColor = props.element.answers?.textColor || props.textColor;

    const result: React.ReactElement[] = [];
    if (props.onEdit) result.push(getAddElement(1));
    props.element.elements?.forEach(c => {
      result.push(<Element key={c.id} element={c} onEdit={props.onEdit} churchSettings={props.churchSettings} textColor={textColor} parentId={props.element.id} onMove={props.onMove} />);
    });
    return result;
  };


  const isImageBg = props.element.answers?.background?.indexOf("/") > -1;

  const getStyle = () => {
    const result: CSSProperties = isImageBg
      ? { backgroundImage: optimizedBackgroundImage(props.element.answers?.background) }
      : { background: props.element.answers?.background };
    if (isImageBg) {
      if (props.element.answers?.focalPoint) result.backgroundPosition = props.element.answers.focalPoint;
      // overlay defaults off (opacity 0) so existing image boxes don't darken
      (result as any)["--overlay-color"] = props.element.answers?.overlayColor || "#000";
      (result as any)["--overlay-opacity"] = props.element.answers?.backgroundOpacity || "0";
    }
    if (props.element.answers?.textColor?.startsWith("var(")) result.color = props.element.answers?.textColor;
    result.padding = 15;
    if (props.element.answers?.rounded === "true") result.borderRadius = 15;
    if (props.element.answers?.translucent === "true") result.opacity = 0.9;

    return result;
  };

  const getClass = () => {
    let result = "elBox";
    if (isImageBg) result += " boxBG";
    let hc = props.element.answers?.headingColor;
    if (hc) {
      hc = hc.replace("var(--", "").replace(")", "");
      result += " headings" + hc[0].toUpperCase() + hc.slice(1);
    }
    let lc = props.element.answers?.linkColor;
    if (lc) {
      lc = lc.replace("var(--", "").replace(")", "");
      result += " links" + lc[0].toUpperCase() + lc.slice(1);
    }
    return result;
  };

  const result = (
    <div id={"el-" + props.element.id} style={getStyle()} className={getClass()}>
      {props.onEdit && (!props.element.elements || props.element.elements?.length === 0) && <p>{Locale.label("websiteElement.box.empty", "Box: Add elements")}</p>}
      {getElements()}
    </div>
  );

  return result;
}
