"use client";

import React, { useState, useEffect, useRef } from "react";
import { ApiHelper, Locale, PersonHelper } from "../../helpers";
import { ConversationStore } from "../../helpers/ConversationStore";
import { SubscriptionManager } from "../../helpers/SubscriptionManager";
import { MessageInterface, UserContextInterface, UserHelper } from "@churchapps/helpers";
import {
  Box,
  Stack,
  TextField,
  IconButton,
  Paper,
  CircularProgress,
  Avatar,
  Icon
} from "@mui/material";
import { EmojiPicker } from "./EmojiPicker";
import { useFormattingShortcuts } from "./FormattingPopup";
import { ErrorMessages } from "../ErrorMessages";

type Props = {
  messageId?: string;
  onUpdate: () => void;
  createConversation: () => Promise<string>;
  conversationId?: string;
  context: UserContextInterface;
  onCancel?: () => void;
};

export function AddNote({ context, onCancel, ...props }: Props) {
  const [message, setMessage] = useState<MessageInterface>();
  const [errors, setErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [emojiAnchorEl, setEmojiAnchorEl] = useState<HTMLElement | null>(null);
  const headerText = props.messageId ? Locale.label("notes.editNote", "Edit note") : Locale.label("notes.addNote", "Add a note");
  const churchId = UserHelper.currentUserChurch?.church?.id || "";
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const { onKeyDown, popup } = useFormattingShortcuts(inputRef, message?.content || "", (content) => {
    setErrors([]);
    setMessage({ ...message, content });
  });

  useEffect(() => {
    if (props.messageId) {
      ApiHelper.get(`/messages/${churchId}/${props.messageId}`, "MessagingApi")
        .then((n: any) => setMessage(n));
    } else {
      setMessage({ conversationId: props.conversationId, content: "" });
    }
    return () => setMessage(undefined);
  }, [props.messageId, props.conversationId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setErrors([]);
    setMessage({ ...message, content: e.target.value });
  };

  const validate = () => {
    const result = [];
    if (!message?.content?.trim()) result.push(Locale.label("notes.validate.content", "Please enter a message"));
    setErrors(result);
    return result.length === 0;
  };

  async function handleSave() {
    if (!validate()) return;

    setIsSubmitting(true);
    let cId = props.conversationId;
    const isNewConversation = !cId;
    if (!cId) cId = await props.createConversation();

    // Join room before sending to ensure broadcast reaches this tab.
    if (isNewConversation && churchId && cId) {
      try { await SubscriptionManager.joinRoom(cId, churchId, context?.person?.id); } catch { /* ignore */ }
    }

    const m = { ...message, conversationId: cId };
    ApiHelper.post("/messages", [m], "MessagingApi")
      .then((saved: MessageInterface[]) => {
        // Apply message locally for instant sender feedback in case broadcast misses.
        const result = Array.isArray(saved) ? saved[0] : saved;
        if (result?.conversationId) ConversationStore.applyMessage(result);
        props.onUpdate();
        setMessage({ ...message, content: "" });
      })
      .catch((error: any) => {
        console.error("Error saving message:", error);
        if (error?.message === "Forbidden") {
          setErrors([Locale.label("notes.cantEditOthers", "You can't edit the message sent by others.")]);
        } else {
          setErrors([error?.message || Locale.label("notes.saveFailed", "Failed to save message. Please try again.")]);
        }
      })
      .finally(() => setIsSubmitting(false));
  }

  async function deleteNote() {
    if (!props.messageId) return;
    if (!window.confirm(Locale.label("notes.confirmDelete", "Delete this note? This cannot be undone."))) return;
    await ApiHelper.delete(`/messages/${props.messageId}`, "MessagingApi");
    ConversationStore.applyDelete(props.messageId, props.conversationId);
    props.onUpdate();
  }

  const deleteFunction = props.messageId ? deleteNote : null;
  const image = PersonHelper.getPhotoUrl(context?.person);

  return (
    <Box sx={{ width: "100%" }}>
      <ErrorMessages errors={errors} />

      <Paper variant="outlined" sx={(theme) => ({ p: 2, bgcolor: theme.palette.mode === "dark" ? "background.default" : "grey.50", borderColor: theme.palette.mode === "dark" ? "grey.800" : "grey.300" })}>
        <Stack direction="row" spacing={2} alignItems="flex-start">
          <Avatar
            src={image}
            alt={context?.person?.name?.display}
            sx={{ width: 48, height: 48 }}
          />

          <Box sx={{ flex: 1 }}>
            <TextField
              fullWidth
              multiline
              rows={2}
              name="noteText"
              aria-label={headerText}
              placeholder={props.messageId ? Locale.label("notes.editMessage", "Edit your message...") : Locale.label("notes.typeMessage", "Type a message...")}
              variant="standard"
              value={message?.content || ""}
              onChange={handleChange}
              onKeyDown={onKeyDown}
              inputRef={inputRef}
              disabled={isSubmitting}
              InputProps={{
                disableUnderline: true,
                sx: {
                  fontSize: "1rem",
                  "& textarea": { resize: "vertical", minHeight: "40px" }
                }
              }}
              sx={(theme) => ({
                bgcolor: theme.palette.mode === "dark" ? "background.paper" : "white",
                borderRadius: 1,
                p: 1,
                border: "1px solid",
                borderColor: theme.palette.mode === "dark" ? "grey.700" : "grey.300",
                "&:hover": { borderColor: theme.palette.mode === "dark" ? "grey.600" : "grey.400" },
                "&.Mui-focused": { borderColor: "primary.main" }
              })}
            />
            {popup}

            <Box sx={{ display: "flex", alignItems: "center", mt: 1 }}>
              {props.messageId && (
                <IconButton
                  size="small"
                  onClick={() => {
                    setMessage({ ...message, content: "" });
                    onCancel?.();
                  }}
                  disabled={isSubmitting}
                  sx={{ color: "grey.700" }}
                >
                  <Icon fontSize="small">cancel</Icon>
                </IconButton>
              )}

              <Box sx={{ flex: 1 }} />
              <Box sx={{ display: "flex", gap: 0.5 }}>
                <IconButton
                  size="small"
                  onClick={(e) => setEmojiAnchorEl(e.currentTarget)}
                  disabled={isSubmitting}
                  sx={{ color: "grey.600" }}
                >
                  <Icon fontSize="small">sentiment_satisfied_alt</Icon>
                </IconButton>
                {deleteFunction && (
                  <IconButton
                    size="small"
                    onClick={deleteFunction}
                    disabled={isSubmitting}
                    sx={{ color: "error.main" }}
                  >
                    <Icon fontSize="small">delete</Icon>
                  </IconButton>
                )}

                <IconButton
                  size="small"
                  color="primary"
                  onClick={handleSave}
                  disabled={isSubmitting || !message?.content?.trim()}
                  sx={{
                    bgcolor: "primary.main",
                    color: "white",
                    "&:hover": { bgcolor: "primary.dark" },
                    "&:disabled": { bgcolor: "action.disabledBackground", color: "action.disabled" }
                  }}
                >
                  {isSubmitting ? <CircularProgress size={18} color="inherit" /> : <Icon fontSize="small">send</Icon>}
                </IconButton>
              </Box>
            </Box>
          </Box>
        </Stack>
      </Paper>
      <EmojiPicker
        anchorEl={emojiAnchorEl}
        open={Boolean(emojiAnchorEl)}
        onClose={() => setEmojiAnchorEl(null)}
        onSelect={(emoji) => setMessage({ ...message, content: (message?.content || "") + emoji })}
      />
    </Box>
  );
}
