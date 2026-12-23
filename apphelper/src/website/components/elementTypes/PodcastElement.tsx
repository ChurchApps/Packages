"use client";

import React, { useEffect, useRef, useState } from "react";
import { ApiHelper, DateHelper } from "../../..";
import { ElementInterface, SectionInterface } from "../../helpers";
import { shareLink } from "../../helpers/shareLink";
import { Locale } from "../../../helpers/Locale";

interface PodcastEpisode {
  guid: string;
  title: string;
  pubDate: string;
  description: string;
  audioUrl: string;
  audioType?: string;
  duration: number;
  image: string;
  episodeNumber: number | null;
  link?: string;
}

interface PodcastFeed {
  title: string;
  description: string;
  image: string;
  link?: string;
  author?: string;
  episodes: PodcastEpisode[];
}

interface Props {
  element: ElementInterface;
  onEdit?: (section: SectionInterface | null, element: ElementInterface) => void;
}

const formatDate = (iso: string) => {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString(DateHelper.locale, { year: "numeric", month: "long", day: "numeric" });
};

const formatDuration = (seconds: number) => {
  if (!seconds || seconds <= 0) return "";
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  if (h > 0) return Locale.label("websiteElement.podcast.durationHours", "{hours} hr {minutes} min").replace("{hours}", String(h)).replace("{minutes}", String(m));
  return m + " min";
};

// The church's own sermon feed (Api /sermons/rss/<churchId>) uses sermon ids as guids, so its episodes download
// through the site's sermon route, which signs B1 uploads and relays audio hosted elsewhere under the sermon title.
const downloadHref = (feedUrl: string, guid: string) => {
  const own = feedUrl.split("?")[0].match(/^https?:\/\/.+\/sermons\/rss\/([A-Za-z0-9_-]+)\/?$/i);
  if (own) return "/api/sermons/download/" + own[1] + "/" + encodeURIComponent(guid);
  return "/api/podcast/download?url=" + encodeURIComponent(feedUrl) + "&guid=" + encodeURIComponent(guid);
};

// Episode list pulled from an external podcast RSS feed (separate from the church's own sermons).
// The Api proxies and normalizes the feed (/content/podcast/feed) because third-party feeds rarely send CORS headers.
export const PodcastElement = ({ element, onEdit }: Props) => {
  const answers: any = element.answers || {};
  const feedUrl = ((answers.feedUrl as string) || "").trim();
  const itemCount = Math.max(1, parseInt(answers.itemCount, 10) || 10);
  const showDates = answers.showDates !== false && answers.showDates !== "false";
  const showDescriptions = answers.showDescriptions !== false && answers.showDescriptions !== "false";

  const [feed, setFeed] = useState<PodcastFeed | null>(null);
  const [error, setError] = useState<string>("");
  const [shareStatus, setShareStatus] = useState<{ guid: string; text: string } | null>(null);
  const shareTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => { if (shareTimer.current) clearTimeout(shareTimer.current); }, []);

  // Shares the episode's page when the feed has one (the church's own feed links to the sermon page), else its audio file.
  const handleShare = async (ep: PodcastEpisode) => {
    const url = ep.link || ep.audioUrl;
    const result = await shareLink({ title: ep.title, text: Locale.label("websiteElement.podcast.shareText", "Check out this episode: \"{title}\" {url}").replace("{title}", ep.title).replace("{url}", url), url });
    const text = result === "copied" ? Locale.label("sermon.linkCopied", "Link copied") : result === "failed" ? Locale.label("sermon.unableToShare", "Unable to share") : "";
    if (!text) return;
    setShareStatus({ guid: ep.guid, text });
    if (shareTimer.current) clearTimeout(shareTimer.current);
    shareTimer.current = setTimeout(() => setShareStatus(null), 3000);
  };

  useEffect(() => {
    if (!feedUrl) { setFeed(null); setError(""); return; }
    let active = true;
    setError("");
    ApiHelper.getAnonymous("/podcast/feed?url=" + encodeURIComponent(feedUrl), "ContentApi")
      .then((data: any) => {
        if (!active) return;
        if (data && Array.isArray(data.episodes)) setFeed(data);
        else { setFeed(null); setError((data && data.error) || Locale.label("websiteElement.podcast.loadError", "Unable to load the podcast feed")); }
      })
      .catch(() => { if (active) { setFeed(null); setError(Locale.label("websiteElement.podcast.loadError", "Unable to load the podcast feed")); } });
    return () => { active = false; };
  }, [feedUrl]);

  if (!feedUrl) {
    if (onEdit) return <div className="podcastEmpty" data-testid="podcast-empty">{Locale.label("websiteElement.podcast.empty", "Podcast: enter a podcast RSS feed URL to show episodes")}</div>;
    return null;
  }

  if (error) {
    return <div className="podcastEmpty" data-testid="podcast-error">{onEdit ? "Podcast: " + error : Locale.label("websiteElement.podcast.unavailable", "This podcast is unavailable right now.")}</div>;
  }

  if (!feed) return null;

  const episodes = feed.episodes.slice(0, itemCount);

  return (
    <div id={"el-" + element.id} className="podcast" data-testid="podcast">
      {(feed.title || feed.image) && (
        <div className="podcastHeader">
          {feed.image && <img className="podcastArtwork" src={feed.image} alt={feed.title || Locale.label("websiteElement.podcast.artwork", "Podcast artwork")} loading="lazy" />}
          <div>
            {feed.title && <h2 className="podcastTitle">{feed.title}</h2>}
            {showDescriptions && feed.description && <p className="podcastDesc">{feed.description}</p>}
          </div>
        </div>
      )}
      {episodes.length === 0 && <div className="podcastEmpty">{Locale.label("websiteElement.podcast.noEpisodes", "No episodes yet.")}</div>}
      <div className="sermonList podcastList" data-testid="podcast-list">
        {episodes.map((ep, index) => {
          const number = ep.episodeNumber ?? (episodes.length - index);
          const meta: React.ReactNode[] = [];
          if (ep.episodeNumber !== null) meta.push(Locale.label("websiteElement.podcast.episodeNumber", "Episode {}").replace("{}", String(ep.episodeNumber)));
          if (showDates && ep.pubDate) meta.push(<span className="sermonCardDate">{formatDate(ep.pubDate)}</span>);
          if (ep.duration > 0) meta.push(formatDuration(ep.duration));
          return (
            <div className="sermonListItem podcastEpisode" id={"ep-" + number} key={ep.guid || index} data-testid="podcast-episode">
              {ep.image && (
                <div className="sermonThumb sermonThumbList">
                  <img src={ep.image} alt={ep.title} loading="lazy" />
                </div>
              )}
              <div className="sermonListBody">
                <h3 className="sermonCardTitle">{ep.title}</h3>
                {meta.length > 0 && (
                  <div className="podcastEpisodeMeta">
                    {meta.map((part, i) => (
                      <span key={i}>
                        {i > 0 && <span className="podcastMetaSep" aria-hidden="true"> · </span>}
                        {part}
                      </span>
                    ))}
                  </div>
                )}
                {showDescriptions && ep.description && <p className="podcastEpisodeDesc">{ep.description}</p>}
                {ep.audioUrl && (
                  <>
                    <audio className="podcastAudio" controls preload="none" src={ep.audioUrl} data-testid="podcast-audio">{ep.audioType ? <source src={ep.audioUrl} type={ep.audioType} /> : null}</audio>
                    {!onEdit && ep.guid && (
                      <div className="podcastActions">
                        <a className="podcastDownload" data-testid="podcast-download" href={downloadHref(feedUrl, ep.guid)} aria-label={Locale.label("websiteElement.podcast.downloadEpisode", "Download {}").replace("{}", ep.title || Locale.label("websiteElement.podcast.episode", "episode"))}>{Locale.label("sermon.download", "Download")}</a>
                        <button type="button" className="podcastShare" data-testid="podcast-share" aria-label={Locale.label("websiteElement.podcast.shareEpisode", "Share {}").replace("{}", ep.title || Locale.label("websiteElement.podcast.episode", "episode"))} onClick={() => handleShare(ep)}>{Locale.label("sermon.share", "Share")}</button>
                        {shareStatus?.guid === ep.guid && <span className="podcastShareStatus" role="status" data-testid="podcast-share-status">{shareStatus.text}</span>}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
