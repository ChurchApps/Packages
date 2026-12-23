"use client";

import React from "react";
// import { MuiTelInput } from "mui-tel-input"; // Temporarily disabled due to MUI v7 compatibility
import { AnswerInterface, QuestionInterface } from "@churchapps/helpers";
import { Checkbox, Select, MenuItem, SelectChangeEvent, FormControl, InputLabel, TextField, FormLabel, FormGroup, FormControlLabel, Box, Typography, Button, Stack, FormHelperText, LinearProgress } from "@mui/material";
import { MarkdownPreviewLight } from "../../markdown/components/markdownEditor/MarkdownPreviewLight";
import { FormFileUpload, FORM_FILE_ACCEPT, Locale } from "../helpers";

export const markdownDescriptionSx = { "& p": { my: 0 }, "& p + p, & ul, & ol": { mt: 1, mb: 0 }, "& ul, & ol": { pl: 3 } };

// Labels are bold, so the outlined border's notch (sized from a hidden copy of the label in its legend) must be bold too or the line runs through the label.
const boldLabelSx = { "& .MuiOutlinedInput-notchedOutline legend": { fontWeight: "bold" } };

interface Props {
  answer: AnswerInterface
  question: QuestionInterface,
  noBackground?: boolean,
  changeFunction: (questionId: string, value: string) => void,
  churchId?: string,
  ref?: React.ForwardedRef<any>,
  onPaymentRequired?: (question: QuestionInterface) => React.ReactNode,
  onFileChange?: (questionId: string, file: File | null) => void,
  pendingFileName?: string,
  uploadProgress?: number
}

interface FileQuestionProps {
  question: QuestionInterface,
  storedFileName?: string,
  pendingFileName?: string,
  uploadProgress?: number,
  onFileChange?: (questionId: string, file: File | null) => void
}

// One PDF, JPG or PNG; the form uploads it to the church's storage when it is submitted.
const FileUploadQuestion: React.FC<FileQuestionProps> = (props) => {
  const [error, setError] = React.useState("");
  const questionId = props.question.id || "";
  const shownName = props.pendingFileName || props.storedFileName;
  const uploading = props.uploadProgress !== undefined;

  const handlePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    e.target.value = "";
    if (!file) return;
    const problem = FormFileUpload.check(file);
    if (problem) {
      setError(Locale.label(problem === "type" ? "formSubmissionEdit.fileTypeError" : "formSubmissionEdit.fileTooLarge"));
      return;
    }
    setError("");
    props.onFileChange?.(questionId, file);
  };

  const handleRemove = () => {
    setError("");
    props.onFileChange?.(questionId, null);
  };

  return (
    <FormControl fullWidth sx={{ my: 1 }} data-testid={"file-question-" + questionId}>
      <FormLabel sx={{ fontWeight: "bold", mb: 1 }}>{props.question.title}</FormLabel>
      <Stack direction="row" spacing={1} alignItems="center" sx={{ flexWrap: "wrap" }}>
        <Button variant="outlined" component="label" size="small" disabled={uploading}>
          {Locale.label("formSubmissionEdit.chooseFile")}
          <input hidden type="file" accept={FORM_FILE_ACCEPT} onChange={handlePick} aria-label={props.question.title} disabled={uploading} />
        </Button>
        {shownName && <Typography variant="body2" data-testid="file-question-name">{shownName}</Typography>}
        {props.pendingFileName && !uploading && <Button size="small" onClick={handleRemove}>{Locale.label("formSubmissionEdit.removeFile")}</Button>}
      </Stack>
      {uploading && (
        <Box sx={{ mt: 1 }}>
          <LinearProgress variant="determinate" value={props.uploadProgress} aria-label={props.question.title} data-testid="file-question-progress" />
          <Typography variant="caption" color="text.secondary" data-testid="file-question-progress-text">{Locale.label("formSubmissionEdit.uploading").replace("{percent}", String(props.uploadProgress))}</Typography>
        </Box>
      )}
      <FormHelperText error={!!error}>{error || Locale.label("formSubmissionEdit.fileHelp")}</FormHelperText>
    </FormControl>
  );
};

export const QuestionEdit = React.forwardRef<any, Props>(({ noBackground = false, ...props }, _ref) => {
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement> | SelectChangeEvent<string>) => {
    props.changeFunction(props.question.id || "", e.target.value);
  };

  const handleCheck = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedOptions = props.answer.value ? props.answer.value.split(",") : [];
    if (e.target.checked) {
      selectedOptions.push(e.target.name);
    } else {
      const idx = selectedOptions.indexOf(e.target.name);
      selectedOptions.splice(idx, 1);
    }
    props.changeFunction(props.question.id || "", selectedOptions.join());
  };

  const q = props.question;
  const description = q.description
    ? <Typography component="div" variant="body2" color="text.secondary" className="question-description" sx={{ mt: 0.5, ...markdownDescriptionSx }}><MarkdownPreviewLight value={q.description} breaks /></Typography>
    : null;

  if (q.fieldType === "Heading") return <><h5>{q.title}</h5>{description}</>;
  else {
    let input;
    const choiceOptions = [];
    const selectedChoices = props.answer?.value ? props.answer.value.split(",") : [];
    if (q.choices !== undefined && q.choices !== null) {
      if (q.fieldType === "Multiple Choice") {
        for (let i = 0; i < q.choices.length; i++) choiceOptions.push(<MenuItem key={q.choices[i].value} value={q.choices[i].value}>{q.choices[i].text}</MenuItem>);
      } else if (q.fieldType === "Checkbox") {
        for (let i = 0; i < q.choices.length; i++) choiceOptions.push(<FormControlLabel key={q.choices[i].value} label={q.choices[i].text} control={<Checkbox onChange={handleCheck} name={q.choices[i].value} checked={selectedChoices.includes(q.choices[i].value || "")} />} />);
      }
    }

    const answerValue = (props.answer === null) ? "" : props.answer.value;
    switch (q.fieldType) {
      case "Textbox": input = <TextField fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} sx={boldLabelSx} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={q.title} placeholder={q.placeholder} value={answerValue} onChange={handleChange} />; break;
      case "Multiple Choice": {
        input = (
          <FormControl fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} sx={boldLabelSx}>
            <InputLabel sx={{ fontWeight: "bold" }}>{q.title}</InputLabel>
            <Select fullWidth label={q.title} value={answerValue} onChange={handleChange}>{choiceOptions}</Select>
          </FormControl>);
        break;
      }
      case "Yes/No": {
        input = (
          <FormControl fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} sx={boldLabelSx}>
            <InputLabel sx={{ fontWeight: "bold" }}>{q.title}</InputLabel>
            <Select fullWidth label={q.title} value={answerValue} onChange={handleChange}>
              <MenuItem value="False">{Locale.label("common.no", "No")}</MenuItem>
              <MenuItem value="True">{Locale.label("common.yes", "Yes")}</MenuItem>
            </Select>
          </FormControl>);
        break;
      }
      case "Checkbox": {
        input = (
          <FormControl fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} sx={{ marginLeft: 1, padding: 1 }}>
            <FormLabel sx={{ fontWeight: "bold" }}>{q.title}</FormLabel>
            <FormGroup>
              {choiceOptions}
            </FormGroup>
          </FormControl>
        );
        break;
      }
      case "Whole Number":
      case "Decimal":
        input = <TextField fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} type="number" sx={boldLabelSx} InputLabelProps={{ shrink: true, sx: { fontWeight: "bold" } }} label={q.title} placeholder={q.placeholder} value={answerValue} onChange={handleChange} />;
        break;
      case "Date": input = <TextField fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} type="date" sx={boldLabelSx} InputLabelProps={{ shrink: true, sx: { fontWeight: "bold" } }} label={q.title} placeholder={q.placeholder} value={answerValue} onChange={handleChange} />; break;
      case "Phone Number": input = <TextField fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} type="tel" sx={boldLabelSx} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={q.title} placeholder="(555) 123-4567" value={answerValue} onChange={handleChange} />; break;
      case "Email": input = <TextField fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} type="email" sx={boldLabelSx} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={q.title} placeholder="john@doe.com" value={answerValue} onChange={handleChange} />; break;
      case "Text Area": input = <TextField fullWidth style={noBackground ? { backgroundColor: "white", borderRadius: "4px" } : {}} multiline rows={4} sx={boldLabelSx} InputLabelProps={{ sx: { fontWeight: "bold" } }} label={q.title} placeholder={q.placeholder} value={answerValue} onChange={handleChange} />; break;
      case "File Upload":
        input = <FileUploadQuestion question={q} storedFileName={props.pendingFileName ? undefined : answerValue} pendingFileName={props.pendingFileName} uploadProgress={props.uploadProgress} onFileChange={props.onFileChange} />;
        break;
      case "Payment":
        input = props.onPaymentRequired ? props.onPaymentRequired(q) : <Box sx={{ p: 2, border: 1, borderColor: "warning.main", borderRadius: 1 }}>{Locale.label("formSubmissionEdit.paymentUnsupported", "Payment processing requires payment provider integration")}</Box>;
        break;
      default: return null;
    }
    if (!description) return input;
    return <Box>{input}{description}</Box>;
  }

});

