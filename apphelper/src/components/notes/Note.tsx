"use client";

import { Icon, IconButton, Stack, Box, Typography } from "@mui/material";
import React, { useState, useEffect } from "react";
import { DateHelper, Locale } from "../../helpers";
import { MessageInterface, PersonInterface, UserContextInterface } from "@churchapps/helpers";
import { PersonAvatar } from "../PersonAvatar";
import { MarkdownPreviewLight } from "../../markdown/components/markdownEditor/MarkdownPreviewLight";

interface Props {
  message: MessageInterface;
  showEditNote: (noteId?: string) => void;
  context: UserContextInterface;
  isEditing?: boolean;
  hideEdit?: boolean;
  historyLink?: string;
}

export const Note: React.FC<Props> = (props) => {
  const [message, setMessage] = useState<MessageInterface | null>(null);

  useEffect(() => setMessage(props.message), [props.message]);

  if (message === null) return null;
  const datePosted = new Date(message.timeUpdated || message.timeSent || NaN);
  const displayDuration = DateHelper.getDisplayDuration(datePosted);
  const displayDateTime = isNaN(datePosted.getTime()) ? "" : DateHelper.prettyDateTime(datePosted);

  const isEdited = message.timeUpdated && message.timeUpdated !== message.timeSent;

  const renderMessageContent = (content: string) => {
    if (!content) return null;
    const imageRegex = /https?:\/\/\S+\.(jpg|jpeg|png|gif|webp|svg)(\?\S*)?/gi;
    const urlRegex = /https?:\/\/\S+/gi;

    const imageMatches: string[] = content.match(imageRegex) || [];
    const allUrls: string[] = content.match(urlRegex) || [];
    const fileMatches = allUrls.filter((url) => !imageMatches.includes(url));

    const textWithoutUrls = content.replace(urlRegex, "").trim();

    return (
      <>
        {textWithoutUrls && (
          // "&&" outranks DisplayBox's "& li { list-style-type: none }" so bullets and numbers show inside a notes panel.
          <Box sx={{ mb: 0.5, fontSize: "0.875rem", overflowWrap: "anywhere", "& p": { m: 0 }, "& p + p": { mt: 1 }, "&& ul, && ol": { my: 0.5, pl: 2.5 }, "&& ul > li": { listStyleType: "disc", mb: 0 }, "&& ol > li": { listStyleType: "decimal", mb: 0 } }} data-testid="note-content">
            <MarkdownPreviewLight value={textWithoutUrls} breaks />
          </Box>
        )}
        {imageMatches.map((url, i) => (
          <Box
            key={`img-${i}-${url}`}
            component="img"
            src={url}
            alt=""
            sx={{ display: "block", maxWidth: "100%", borderRadius: 1, mt: 0.5 }}
          />
        ))}
        {fileMatches.map((url, i) => (
          <Box
            key={`file-${i}-${url}`}
            component="a"
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.75,
              mt: 0.5,
              px: 1.25,
              py: 0.75,
              bgcolor: "action.hover",
              border: "1px solid",
              borderColor: "divider",
              borderRadius: 1,
              textDecoration: "none",
              color: "text.primary",
              "&:hover": { bgcolor: "action.selected" }
            }}
          >
            <Icon sx={{ fontSize: 18 }}>attach_file</Icon>
            <Typography variant="caption" sx={{ fontWeight: 500 }}>
              {Locale.label("notes.openFile", "Open file")}
            </Typography>
          </Box>
        ))}
      </>
    );
  };

  return (
    <Box
      sx={{
        display: "flex",
        gap: 2,
        mb: 2,
        p: 1,
        borderRadius: 1,
        bgcolor: props.isEditing ? "rgba(255, 243, 224, 0.5)" : "transparent",
        border: props.isEditing ? "1px solid #FFA726" : "none",
        transition: "background-color 0.3s, border 0.3s",
        "&:hover": { bgcolor: "action.hover" }
      }}
    >
      <PersonAvatar person={message.person as PersonInterface} size="small" />
      <Box sx={{ flex: 1 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
          <Box sx={{ flex: 1 }}>
            <Stack direction="row" alignItems="center" spacing={1} sx={{ mb: 0.5 }}>
              <Typography variant="subtitle2" fontWeight="bold">
                {message.person?.name?.display}
              </Typography>
              <Typography variant="caption" color="text.secondary" title={displayDateTime} data-testid="note-timestamp">
                {displayDateTime ? `${displayDateTime} · ${displayDuration}` : displayDuration}
              </Typography>
              {isEdited && (props.historyLink
                ? (
                  <Typography variant="caption" component="a" href={props.historyLink} color="text.secondary" sx={{ textDecoration: "underline" }} data-testid="note-history-link">
                    {Locale.label("notes.editedViewHistory", "(edited · view history)")}
                  </Typography>
                )
                : (
                  <Typography variant="caption" color="text.secondary">
                    {Locale.label("notes.edited", "(edited)")}
                  </Typography>
                ))}
            </Stack>
            <Box>{renderMessageContent(message.content || "")}</Box>
          </Box>
          {(message?.id && message.personId === props.context?.person.id && !props.hideEdit) && (
            <IconButton
              size="small"
              aria-label="editNote"
              onClick={() => props.showEditNote(message.id)}
              sx={{ opacity: 0.7, "&:hover": { opacity: 1 } }}
            >
              <Icon fontSize="small">edit</Icon>
            </IconButton>
          )}
        </Stack>
      </Box>
    </Box>
  );
};
