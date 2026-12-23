"use client";

import React, { useState, useEffect, useRef, Suspense, lazy } from "react";
import { InputBox } from "./InputBox";
import { SmallButton } from "./SmallButton";
import { Loading } from "./Loading";
import { Locale } from "../helpers";
import { selectDefaultCropBox } from "./selectDefaultCropBox";

const Cropper = lazy(() => Promise.all([
  import("react-cropper"),
  import("cropperjs/dist/cropper.css")
]).then(([module]) => ({ default: module.default })));

interface Props {
  title?: string;
  photoUrl: string;
  aspectRatio: number;
  onUpdate: (dataUrl?: string) => void;
  onCancel?: () => void;
  outputWidth?: number;
  outputHeight?: number;
  hideDelete?: boolean;
}

export function ImageEditor(props: Props) {
  const [photoSrc, setPhotoSrc] = useState<string>("");
  const [croppedImageDataUrl, setCroppedImageDataUrl] = useState<string>("");
  const [cropperReady, setCropperReady] = useState<boolean>(false);
  const cropperRef = useRef<HTMLImageElement>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) {
        window.clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  const handleSave = () => {
    // The live crop comes first: the debounced one can be 200 ms old.
    const crop = renderCrop() || croppedImageDataUrl;
    // An empty value deletes the photo, so never send one for a photo that has not loaded.
    if (photoSrc && !crop) return;
    props.onUpdate(crop);
  };

  const handleDelete = () => props.onUpdate("");

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    let files;
    if (e.target) {
      files = e.target.files;
    }
    if (!files || files.length === 0) return;

    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result?.toString() || "";
      setPhotoSrc(url);
      setCroppedImageDataUrl("");
    };
    reader.readAsDataURL(files[0]);

    // Clear the input value to allow re-uploading the same file
    e.target.value = "";
  };

  const selectDefaultCropZone = () => {
    const imageElement: any = cropperRef?.current;
    const cropper: any = imageElement?.cropper;
    if (!cropper) return; // The editor was closed right after the photo loaded.
    if (props.aspectRatio === 0) {
      const containerData = cropper.getContainerData();
      const imgWidth = cropper.getImageData().width;
      const imgHeight = cropper.getImageData().height;
      const effectiveWidth = (containerData.width > imgWidth) ? imgWidth : containerData.width;
      const effectiveHeight = (containerData.height > imgHeight) ? imgHeight : containerData.height;
      cropper.setCropBoxData({ width: effectiveWidth, height: effectiveHeight, left: (containerData.width - effectiveWidth) / 2.0, top: (containerData.height - effectiveHeight) / 2.0 });
    } else {
      const canvasData = cropper.getCanvasData();
      cropper.setCropBoxData(selectDefaultCropBox(canvasData, props.aspectRatio));
    }

  };

  const renderCrop = (): string => {
    const imageElement: any = cropperRef.current;
    const cropper: any = imageElement?.cropper;
    if (!cropper) return "";

    //Do not enlarge if less
    const imageData = cropper.getImageData();
    let width = props.outputWidth || 400;
    let height = props.outputHeight || 300;
    if (imageData.naturalWidth < width && imageData.naturalHeight < height) {
      width = imageData.naturalWidth;
      height = imageData.naturalHeight;
    }

    return cropper.getCroppedCanvas({ width, height })?.toDataURL("image/png", 0.4) || "";
  };

  const handleCrop = () => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }

    timeoutRef.current = window.setTimeout(() => {
      const url = renderCrop();
      if (url) setCroppedImageDataUrl(url);
    }, 200);
  };

  useEffect(() => { setPhotoSrc(props.photoUrl); }, [props.photoUrl]);
  useEffect(() => { setCropperReady(false); }, [photoSrc]);

  return (
    <InputBox
      id="cropperBox"
      headerIcon=""
      headerText={props.title}
      ariaLabelDelete="deletePhoto"
      saveText={Locale.label("common.update")}
      saveFunction={handleSave}
      isSubmitting={!!photoSrc && !cropperReady}
      cancelFunction={props.onCancel}
      deleteFunction={(!props.hideDelete) ? handleDelete : undefined}
      headerActionContent={
        <div>
          <input type="file" onChange={handleUpload} id="fileUpload" accept="image/*" style={{ display: "none" }} />
          <SmallButton
            icon="upload"
            text={Locale.label("gallery.upload", "Upload")}
            onClick={() => {
              document.getElementById("fileUpload")?.click();
            }}
          />
        </div>
      }
    >
      <Suspense fallback={<Loading />}>
        {photoSrc ? <Cropper
          ref={cropperRef}
          src={photoSrc}
          key={photoSrc}
          style={{ height: 240, width: "100%" }}
          aspectRatio={props.aspectRatio}
          guides={false}
          crop={handleCrop}
          autoCropArea={1}
          viewMode={0}
          responsive={true}
          restore={false}
          checkOrientation={false}
          background={false}
          ready={() => {
            setCropperReady(true);
            setTimeout(selectDefaultCropZone, 100);
          }}
        /> : null}
      </Suspense>
    </InputBox>
  );
}
