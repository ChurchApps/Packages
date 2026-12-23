"use client";

import { useEffect, useState } from "react";
import { Button } from "@mui/material";
import { ElementInterface, EnvironmentHelper } from "../../helpers";
import { Loading, UserHelper } from "../../..";
import { FormSubmissionEdit } from "../../../forms";
import { ApiHelper } from "../../..";
import type { ChurchInterface } from "@churchapps/helpers";
import { Locale } from "../../../helpers/Locale";

interface Props {
  element: ElementInterface;
  church: ChurchInterface;
}

export interface FormInterface { id?: string, name?: string, contentType?: string, restricted?: boolean, accessStartTime?: Date, accessEndTime?: Date, archived: boolean, action?: string, thankYouMessage?: string, photoUrl?: string, displayMode?: "standard" | "conversational" }

export const FormElement = (props: Props) => {
  const [addFormId, setAddFormId] = useState<string>("");
  const [isFormSubmitted, setIsFormSubmitted] = useState<boolean>(false);
  const [unRestrictedFormId, setUnRestrictedFormId] = useState<string>("");
  const formId = props.element.answers.formId;
  const [form, setForm] = useState<FormInterface | undefined>(undefined);


  useEffect(() => {
    if (formId && props.church) {
      loadData();
    }
  }, [formId, props.church]);

  const loadData = async () => {
    await EnvironmentHelper.init();
    ApiHelper.get(
      "/forms/standalone/" + formId + "?churchId=" + props.church.id,
      "MembershipApi"
    ).then((data: any) => {
      if (data.restricted) setAddFormId(formId);
      else setUnRestrictedFormId(formId);
      setForm(data);
    });
  };

  const handleUpdate = () => setIsFormSubmitted(true);

  if (!(props.church && formId && (addFormId || unRestrictedFormId))) {
    return <Loading />;
  }

  if (isFormSubmitted) {
    return (
      <p>
        {form?.thankYouMessage ? form.thankYouMessage : Locale.label("websiteElement.form.submitted", "Your form has been successfully submitted.")}
        <Button
          variant="text"
          size="small"
          onClick={() => setIsFormSubmitted(false)}
          data-testid="form-fill-again-button"
        >
          {Locale.label("websiteElement.form.fillAgain", "Fill Again")}
        </Button>
      </p>
    );
  }

  return (
    <>
      {form?.photoUrl && (
        <img
          src={form.photoUrl}
          alt={form.name || ""}
          data-testid="form-header-photo"
          style={{ display: "block", width: "100%", aspectRatio: "16 / 9", objectFit: "cover", borderRadius: 8, marginBottom: 16 }}
        />
      )}
      <FormSubmissionEdit
        churchId={props.church.id}
        addFormId={addFormId}
        unRestrictedFormId={unRestrictedFormId}
        contentType="form"
        contentId={formId}
        formSubmissionId=""
        personId={UserHelper?.person?.id}
        updatedFunction={handleUpdate}
        showHeader={false}
        noBackground={true}
        displayMode={form?.displayMode}
      />
    </>
  );
};
