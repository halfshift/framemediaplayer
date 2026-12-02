const fileInput = document.querySelector("#fileInput");
const video = document.querySelector("#video");
const audio = document.querySelector("#audio");
const playerCard = document.querySelector(".player-card");
const youtubeForm = document.querySelector("#youtubeForm");
const youtubeUrlInput = document.querySelector("#youtubeUrl");
const youtubePlayer = document.querySelector("#youtubePlayer");
const youtubeQueueButton = document.querySelector("#youtubeQueueButton");
const dropZone = document.querySelector("#dropZone");
const emptyState = document.querySelector("#emptyState");
const audioState = document.querySelector("#audioState");
const fileName = document.querySelector("#fileName");
const fileMeta = document.querySelector("#fileMeta");
const statusMessage = document.querySelector("#statusMessage");
const fileIndicator = document.querySelector(".file-indicator");
const chooseButton = document.querySelector("#chooseButton");
const shuffleButton = document.querySelector("#shuffleButton");
const repeatButton = document.querySelector("#repeatButton");
const repeatBadge = document.querySelector("#repeatBadge");
const playlistToggle = document.querySelector("#playlistToggle");
const playlistCount = document.querySelector("#playlistCount");
const playlistPanel = document.querySelector("#playlistPanel");
const playlistSummary = document.querySelector("#playlistSummary");
const playlistItems = document.querySelector("#playlistItems");
const previousButton = document.querySelector("#previousButton");
const playButton = document.querySelector("#playButton");
const nextButton = document.querySelector("#nextButton");
const seekBar = document.querySelector("#seekBar");
const currentTimeDisplay = document.querySelector("#currentTime");
const durationDisplay = document.querySelector("#duration");
const volumeMuteButton = document.querySelector("#volumeMuteButton");
const volumeSlider = document.querySelector("#volumeSlider");
const dropModeToggle = document.querySelector("#dropModeToggle");
const dropModeState = document.querySelector("#dropModeState");
const audioTrackSelect = document.querySelector("#audioTrackSelect");
const subtitleTrackSelect = document.querySelector("#subtitleTrackSelect");

const AUDIO_EXTENSIONS = new Set([
  "aac", "aif", "aiff", "flac", "m4a", "m4b", "mka", "mid", "midi", "mp3",
  "oga", "ogg", "opus", "wav", "weba",
]);
const VIDEO_EXTENSIONS = new Set([
  "3gp", "avi", "m2ts", "m4v", "mkv", "mov", "mp4", "mpeg", "mpg",
  "mts", "ogv", "ts", "webm",
]);

const playlist = [];
let activeMedia = video;
let currentIndex = -1;
let shuffleEnabled = false;
let shuffleOrder = [];
let shufflePosition = 0;
let repeatMode = "off";
let dropsAddToPlaylist = true;
let lastVolume = 1;
let playerVolume = 1;
let playerMuted = false;
let stageClickTimeout = null;
let youtubeMode = false;
let currentYouTubeVideoId = "";
let youtubeApiPromise = null;
let youtubePlayerApi = null;
let youtubePlayerApiReady = false;

function resetTrackSelectors() {
  audioTrackSelect.replaceChildren(new Option("Browser default", "default"));
  subtitleTrackSelect.replaceChildren(new Option("Off", "off"));
}

function getSubtitleTracks(mediaElement) {
  return Array.from(mediaElement.textTracks || [])
    .map((track, index) => ({ track, index }))
    .filter(({ track }) => track.kind === "subtitles" || track.kind === "captions");
}

function getTrackLabel(track, index, kind) {
  const label = track.label || `${kind} ${index + 1}`;
  return track.language && track.language !== label ? `${label} · ${track.language}` : label;
}

function getYouTubeVideoId(value) {
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }

  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  const hostname = url.hostname.toLowerCase().replace(/^www\./, "");
  if (!["youtube.com", "m.youtube.com", "music.youtube.com", "youtube-nocookie.com", "youtu.be"].includes(hostname)) {
    return null;
  }

  let videoId = "";
  if (hostname === "youtu.be") {
    videoId = url.pathname.split("/").filter(Boolean)[0] || "";
  } else if (url.pathname === "/watch") {
    videoId = url.searchParams.get("v") || "";
  } else {
    videoId = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?#]+)/)?.[1] || "";
  }

  return /^[A-Za-z0-9_-]{11}$/.test(videoId) ? videoId : null;
}

function loadYouTubeApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (youtubeApiPromise) return youtubeApiPromise;

  youtubeApiPromise = new Promise((resolve, reject) => {
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    const script = document.createElement("script");
    script.src = "https://www.youtube.com/iframe_api";
    script.async = true;
    script.addEventListener("error", () => reject(new Error("Could not load YouTube's player API.")), { once: true });
    document.head.append(script);
  });
  return youtubeApiPromise;
}

function updateYouTubeVideoInfo(player) {
  if (!youtubeMode) return;
  const data = player.getVideoData();
  if (data.video_id) currentYouTubeVideoId = data.video_id;
  const currentTrack = playlist[currentIndex];
  if (currentTrack?.source === "youtube" && data.title) {
    currentTrack.title = data.title;
    renderPlaylist();
  }
  fileName.textContent = data.title || `YouTube video · ${currentYouTubeVideoId}`;
  fileMeta.textContent = "Embedded YouTube player · requires internet";
}

function handleYouTubeStateChange(event) {
  if (!youtubeMode) return;
  updateYouTubeVideoInfo(event.target);

  if (event.data === window.YT.PlayerState.PLAYING) {
    setStatus("");
    return;
  }

  if (event.data !== window.YT.PlayerState.ENDED) return;
  if (repeatMode === "one") {
    loadTrack(currentIndex, true);
  } else if (getNextTrackIndex(repeatMode === "all") !== -1) {
    playNext();
  } else {
    setStatus("Video finished.");
  }
}

function initializeYouTubePlayer() {
  loadYouTubeApi().then((YT) => {
    if (!youtubePlayerApi) {
      youtubePlayerApi = new YT.Player(youtubePlayer, {
        events: {
          onReady: (event) => {
            youtubePlayerApiReady = true;
            updateYouTubeVideoInfo(event.target);
          },
          onStateChange: handleYouTubeStateChange,
          onError: (event) => {
            if (!youtubeMode) return;
            const message = event.data === 101 || event.data === 150
              ? "This video doesn’t allow embedded playback."
              : `YouTube player error (${event.data}).`;
            setStatus(message, true);
          },
        },
      });
    } else if (youtubePlayerApiReady && youtubeMode) {
      youtubePlayerApi.loadVideoById(currentYouTubeVideoId);
    }
  }).catch((error) => {
    console.error("Could not initialize YouTube playback controls:", error);
    if (youtubeMode) {
      setStatus("Video playback may work, but YouTube titles and playlist controls are unavailable.", true);
    }
  });
}

function playYouTubeVideo(videoId, index, autoplay = true) {
  if (location.protocol !== "http:" && location.protocol !== "https:") {
    setStatus("YouTube links work when this player is hosted on a website. Local files can still be played here.", true);
    return;
  }

  for (const mediaElement of [video, audio]) {
    mediaElement.pause();
    mediaElement.removeAttribute("src");
    mediaElement.load();
  }
  activeMedia = video;
  video.hidden = true;
  audio.hidden = true;
  audioState.hidden = true;
  resetTrackSelectors();
  youtubeMode = true;
  currentYouTubeVideoId = videoId;
  currentIndex = index;
  playerCard.classList.add("youtube-active");
  youtubePlayer.hidden = false;
  emptyState.hidden = true;
  dropZone.classList.add("has-media");
  const currentTrack = playlist[index];
  fileName.textContent = currentTrack?.title || `YouTube video · ${videoId}`;
  fileMeta.textContent = "Embedded YouTube player · requires internet";
  fileIndicator.classList.add("ready");
  if (shuffleEnabled) shufflePosition = shuffleOrder.indexOf(index);
  if (youtubePlayerApiReady) {
    if (autoplay) {
      youtubePlayerApi.loadVideoById(videoId);
    } else {
      youtubePlayerApi.cueVideoById(videoId);
    }
  } else {
    const embedUrl = new URL(`https://www.youtube-nocookie.com/embed/${videoId}`);
    embedUrl.search = new URLSearchParams({
      autoplay: autoplay ? "1" : "0",
      controls: "1",
      playsinline: "1",
      rel: "0",
      enablejsapi: "1",
      origin: location.origin,
    });
    youtubePlayer.src = embedUrl.toString();
    initializeYouTubePlayer();
  }
  renderPlaylist();
  updateControls();
  setStatus("");
}

function addYouTubeToPlaylist(videoId) {
  if (location.protocol !== "http:" && location.protocol !== "https:") {
    setStatus("YouTube links work when this player is hosted on a website. Local files can still be played here.", true);
    return -1;
  }

  const index = playlist.length;
  playlist.push({ source: "youtube", videoId, title: "" });
  if (shuffleEnabled) updateShuffleOrder();
  playlistPanel.hidden = false;
  renderPlaylist();
  updateControls();
  return index;
}

function queueYouTubeVideo(videoId) {
  const index = addYouTubeToPlaylist(videoId);
  if (index === -1) return;
  if (currentIndex === -1) {
    loadTrack(index, true);
    return;
  }
  setStatus("YouTube video added to the playlist.");
}

function updateTrackControls() {
  const hasTrack = currentIndex !== -1 && playlist[currentIndex]?.source !== "youtube";
  const nativeAudioTracks = Array.from(activeMedia.audioTracks || []);
  const subtitleTracks = getSubtitleTracks(activeMedia);
  resetTrackSelectors();

  nativeAudioTracks.forEach((track, index) => {
    audioTrackSelect.add(new Option(getTrackLabel(track, index, "Audio"), String(index)));
  });
  subtitleTracks.forEach(({ track, index }, ordinal) => {
    subtitleTrackSelect.add(new Option(getTrackLabel(track, ordinal, "Subtitle"), String(index)));
  });

  const enabledAudioIndex = nativeAudioTracks.findIndex((track) => track.enabled);
  if (enabledAudioIndex !== -1) {
    audioTrackSelect.value = String(enabledAudioIndex);
  }
  const showingSubtitle = subtitleTracks.find(({ track }) => track.mode === "showing");
  if (showingSubtitle) {
    subtitleTrackSelect.value = String(showingSubtitle.index);
  }

  audioTrackSelect.disabled = !hasTrack || nativeAudioTracks.length < 2;
  subtitleTrackSelect.disabled = !hasTrack || subtitleTracks.length === 0;
}

function selectAudioTrack(value) {
  const tracks = Array.from(activeMedia.audioTracks || []);
  if (tracks.length < 2) return;

  const defaultIndex = Math.max(0, tracks.findIndex((track) => track.kind === "main"));
  const selectedIndex = value === "default" ? defaultIndex : Number(value);
  if (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= tracks.length) {
    updateTrackControls();
    return;
  }

  tracks.forEach((track, index) => {
    track.enabled = index === selectedIndex;
  });
  updateTrackControls();
}

function selectSubtitleTrack(value) {
  const selectableTracks = getSubtitleTracks(activeMedia);
  const selectedIndex = value === "off" ? -1 : Number(value);
  for (const { track, index } of selectableTracks) {
    track.mode = index === selectedIndex ? "showing" : "disabled";
  }
  updateTrackControls();
}

function addTrackListListeners(mediaElement) {
  const update = () => {
    if (mediaElement === activeMedia) updateTrackControls();
  };
  for (const trackList of [mediaElement.audioTracks, mediaElement.textTracks]) {
    if (!trackList?.addEventListener) continue;
    for (const eventName of ["addtrack", "removetrack", "change"]) {
      trackList.addEventListener(eventName, update);
    }
  }
}

function getFileExtension(file) {
  const lastDot = file.name.lastIndexOf(".");
  return lastDot === -1 ? "" : file.name.slice(lastDot + 1).toLowerCase();
}

function isSupportedMediaFile(file) {
  return file.type.startsWith("audio/")
    || file.type.startsWith("video/")
    || AUDIO_EXTENSIONS.has(getFileExtension(file))
    || VIDEO_EXTENSIONS.has(getFileExtension(file));
}

function getMediaKind(file) {
  if (file.type.startsWith("audio/")) return "audio";
  if (file.type.startsWith("video/")) return "video";
  return AUDIO_EXTENSIONS.has(getFileExtension(file)) ? "audio" : "video";
}

function formatBytes(bytes) {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = Math.floor(seconds % 60);
  const hours = Math.floor(minutes / 60);
  const displayMinutes = minutes % 60;
  const time = `${displayMinutes}:${String(remainingSeconds).padStart(2, "0")}`;
  return hours ? `${hours}:${String(displayMinutes).padStart(2, "0")}:${String(remainingSeconds).padStart(2, "0")}` : time;
}

function setStatus(message, isWarning = false) {
  statusMessage.textContent = message;
  statusMessage.classList.toggle("is-warning", isWarning);
}

function updateStatus(skippedCount = 0) {
  const messages = [];
  if (skippedCount > 0) {
    messages.push(`${skippedCount} file${skippedCount === 1 ? "" : "s"} skipped; choose a supported video or audio file.`);
  }
  const currentTrack = playlist[currentIndex];
  if (currentTrack?.source !== "youtube" && currentTrack && getFileExtension(currentTrack.file) === "mp4"
    && activeMedia.canPlayType('audio/mp4; codecs="mp4a.40.2"') === "") {
    messages.push("This browser doesn’t report AAC audio support. MP4 media may use AAC; try a browser with AAC codecs or a file with compatible audio.");
  }
  setStatus(messages.join(" "), skippedCount === 0 && messages.length > 0);
}

function syncPlayButton() {
  const isPlaying = !activeMedia.paused;
  playButton.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
  playButton.title = isPlaying ? "Pause" : "Play";
  playButton.classList.toggle("is-playing", isPlaying);
}

function updateTransportControls() {
  const hasTrack = currentIndex !== -1;
  previousButton.disabled = !hasTrack || (!youtubeMode && activeMedia.currentTime <= 3 && getPreviousTrackIndex() === -1);
  playButton.disabled = !hasTrack;
  nextButton.disabled = !hasTrack || getNextTrackIndex(repeatMode === "all") === -1;
  seekBar.disabled = !hasTrack || !Number.isFinite(activeMedia.duration);
  volumeMuteButton.disabled = !hasTrack;
  volumeSlider.disabled = !hasTrack;
  syncPlayButton();
}

function updateControls() {
  const playlistItemCount = playlist.length;
  const hasMedia = playlistItemCount > 0;
  shuffleButton.disabled = !hasMedia;
  shuffleButton.setAttribute("aria-pressed", String(shuffleEnabled));
  shuffleButton.setAttribute("aria-label", `Shuffle ${shuffleEnabled ? "on" : "off"}`);
  shuffleButton.title = `Shuffle ${shuffleEnabled ? "on" : "off"}`;
  shuffleButton.classList.toggle("is-active", shuffleEnabled);

  repeatButton.disabled = !hasMedia;
  repeatButton.setAttribute("aria-label", `Repeat ${repeatMode}`);
  repeatButton.title = `Repeat ${repeatMode}`;
  repeatButton.classList.toggle("is-active", repeatMode !== "off");
  repeatBadge.hidden = repeatMode !== "one";

  playlistToggle.disabled = !hasMedia;
  playlistToggle.setAttribute("aria-expanded", String(!playlistPanel.hidden));
  playlistToggle.classList.toggle("is-active", !playlistPanel.hidden);
  playlistCount.textContent = String(playlistItemCount);
  const itemCount = `${playlistItemCount} item${playlistItemCount === 1 ? "" : "s"}`;
  playlistToggle.setAttribute("aria-label", `${playlistPanel.hidden ? "Show" : "Hide"} playlist, ${itemCount}`);
  playlistSummary.textContent = itemCount;

  dropModeToggle.setAttribute("aria-checked", String(dropsAddToPlaylist));
  dropModeToggle.setAttribute("aria-label", dropsAddToPlaylist
    ? "Dropped files will be added to the playlist"
    : "Dropped files will replace the playlist and start playing");
  dropModeState.textContent = dropsAddToPlaylist ? "Add to playlist" : "Replace & play";
  updateTrackControls();
  updateTransportControls();
}

function renderPlaylist() {
  playlistItems.replaceChildren();

  playlist.forEach((track, index) => {
    const item = document.createElement("li");
    const selectButton = document.createElement("button");
    const number = document.createElement("span");
    const name = document.createElement("span");
    const removeButton = document.createElement("button");

    item.className = "playlist-row";
    selectButton.type = "button";
    selectButton.className = "playlist-item";
    selectButton.dataset.index = String(index);
    selectButton.classList.toggle("is-current", index === currentIndex);
    if (index === currentIndex) {
      selectButton.setAttribute("aria-current", "true");
    } else {
      selectButton.removeAttribute("aria-current");
    }

    number.className = "playlist-number";
    number.textContent = String(index + 1).padStart(2, "0");
    name.className = "playlist-name";
    name.textContent = track.source === "youtube"
      ? track.title || `YouTube video · ${track.videoId}`
      : track.file.name;
    selectButton.append(number, name);

    removeButton.type = "button";
    removeButton.className = "remove-track";
    removeButton.dataset.removeIndex = String(index);
    removeButton.setAttribute("aria-label", `Remove ${name.textContent} from playlist`);
    removeButton.title = `Remove ${name.textContent}`;
    removeButton.textContent = "×";

    item.append(selectButton, removeButton);
    playlistItems.append(item);
  });
}

function updateShuffleOrder() {
  shuffleOrder = playlist.map((_, index) => index);
  for (let index = shuffleOrder.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffleOrder[index], shuffleOrder[swapIndex]] = [shuffleOrder[swapIndex], shuffleOrder[index]];
  }

  const currentPosition = shuffleOrder.indexOf(currentIndex);
  if (currentPosition > 0) {
    [shuffleOrder[0], shuffleOrder[currentPosition]] = [shuffleOrder[currentPosition], shuffleOrder[0]];
  }
  shufflePosition = Math.max(0, shuffleOrder.indexOf(currentIndex));
}

function getNextTrackIndex(allowWrap) {
  if (shuffleEnabled) {
    if (shufflePosition + 1 < shuffleOrder.length) {
      return shuffleOrder[shufflePosition + 1];
    }
    if (!allowWrap) return -1;
    return shuffleOrder.find((index) => index !== currentIndex) ?? currentIndex;
  }

  if (currentIndex + 1 < playlist.length) {
    return currentIndex + 1;
  }
  return allowWrap ? 0 : -1;
}

function getPreviousTrackIndex() {
  if (shuffleEnabled) {
    if (shufflePosition > 0) {
      return shuffleOrder[shufflePosition - 1];
    }
    if (repeatMode === "all" && playlist.length > 1) {
      return shuffleOrder[shuffleOrder.length - 1];
    }
    return -1;
  }

  if (currentIndex > 0) {
    return currentIndex - 1;
  }
  return repeatMode === "all" && playlist.length > 1 ? playlist.length - 1 : -1;
}

function stopYouTubePlayback() {
  youtubeMode = false;
  currentYouTubeVideoId = "";
  if (youtubePlayerApiReady) {
    youtubePlayerApi.stopVideo();
  } else {
    youtubePlayer.removeAttribute("src");
  }
  youtubePlayer.hidden = true;
  playerCard.classList.remove("youtube-active");
}

function loadTrack(index, autoplay = false) {
  const track = playlist[index];
  if (!track) return;

  if (track.source === "youtube") {
    playYouTubeVideo(track.videoId, index, autoplay);
    return;
  }

  stopYouTubePlayback();
  resetTrackSelectors();
  const nextMedia = track.kind === "audio" ? audio : video;
  if (activeMedia !== nextMedia) {
    activeMedia.pause();
    activeMedia.removeAttribute("src");
    activeMedia.load();
  }
  activeMedia = nextMedia;
  activeMedia.volume = playerVolume;
  activeMedia.muted = playerMuted;
  video.volume = playerVolume;
  video.muted = playerMuted;

  currentIndex = index;
  activeMedia.pause();
  activeMedia.src = track.url;
  activeMedia.loop = repeatMode === "one";
  activeMedia.load();
  video.hidden = track.kind !== "video";
  audio.hidden = true;
  audioState.hidden = track.kind !== "audio";
  dropZone.classList.add("has-media");
  emptyState.hidden = true;

  fileName.textContent = track.file.name;
  fileMeta.textContent = `${formatBytes(track.file.size)} · ${track.kind === "audio" ? "Audio" : "Video"} · played locally`;
  fileIndicator.classList.add("ready");
  seekBar.value = "0";
  currentTimeDisplay.textContent = "0:00";
  durationDisplay.textContent = "0:00";
  if (shuffleEnabled) {
    shufflePosition = shuffleOrder.indexOf(index);
  }

  renderPlaylist();
  updateControls();
  updateStatus();

  if (autoplay) {
    const playback = activeMedia.play();
    if (playback) {
      playback.catch(() => {
        setStatus("Playback didn’t start automatically. Press play to continue.");
      });
    }
  }
}

function clearCurrentTrack() {
  stopYouTubePlayback();
  resetTrackSelectors();
  for (const mediaElement of [video, audio]) {
    mediaElement.pause();
    mediaElement.removeAttribute("src");
    mediaElement.load();
  }
  activeMedia = video;
  video.hidden = true;
  audio.hidden = true;
  audioState.hidden = true;
  dropZone.classList.remove("has-media");
  emptyState.hidden = false;
  currentIndex = -1;
  fileName.textContent = "No media selected";
  fileMeta.textContent = "Video and audio files · played locally";
  fileIndicator.classList.remove("ready");
  seekBar.value = "0";
  seekBar.max = "0";
  currentTimeDisplay.textContent = "0:00";
  durationDisplay.textContent = "0:00";
}

function removeTrack(index) {
  if (index < 0 || index >= playlist.length) return;

  const removedTrack = playlist[index];
  const wasCurrent = index === currentIndex;
  const wasPlaying = wasCurrent && (youtubeMode
    ? youtubePlayerApiReady && youtubePlayerApi.getPlayerState() === window.YT.PlayerState.PLAYING
    : !activeMedia.paused);
  const previousShufflePosition = shufflePosition;

  if (wasCurrent) {
    if (youtubeMode) stopYouTubePlayback();
    else activeMedia.pause();
  }
  playlist.splice(index, 1);
  shuffleOrder = shuffleOrder
    .filter((trackIndex) => trackIndex !== index)
    .map((trackIndex) => trackIndex > index ? trackIndex - 1 : trackIndex);

  if (playlist.length === 0) {
    clearCurrentTrack();
    shuffleOrder = [];
    shufflePosition = 0;
    renderPlaylist();
    updateControls();
  } else if (wasCurrent) {
    currentIndex = -1;
    if (shuffleEnabled) {
      const nextPosition = Math.min(previousShufflePosition, shuffleOrder.length - 1);
      loadTrack(shuffleOrder[nextPosition], wasPlaying);
    } else {
      loadTrack(Math.min(index, playlist.length - 1), wasPlaying);
    }
  } else {
    if (index < currentIndex) currentIndex -= 1;
    if (shuffleEnabled) {
      shufflePosition = shuffleOrder.indexOf(currentIndex);
    }
    renderPlaylist();
    updateControls();
  }

  if (removedTrack.source !== "youtube") URL.revokeObjectURL(removedTrack.url);
  updateStatus();
}

function clearPlaylist() {
  clearCurrentTrack();
  for (const track of playlist) {
    if (track.source !== "youtube") URL.revokeObjectURL(track.url);
  }
  playlist.length = 0;
  shuffleOrder = [];
  shufflePosition = 0;
  renderPlaylist();
  updateControls();
}

function addFiles(files, { replace = false, autoplay = false } = {}) {
  const validFiles = files.filter(isSupportedMediaFile);
  const skippedCount = files.length - validFiles.length;
  if (validFiles.length === 0) {
    updateStatus(skippedCount);
    return;
  }

  if (replace) {
    clearPlaylist();
  }

  const firstNewIndex = playlist.length;
  for (const file of validFiles) {
    playlist.push({ file, url: URL.createObjectURL(file), kind: getMediaKind(file) });
  }

  if (shuffleEnabled) updateShuffleOrder();
  if (currentIndex === -1) {
    loadTrack(firstNewIndex, autoplay);
  }

  renderPlaylist();
  updateControls();
  updateStatus(skippedCount);
}

function playNext(allowWrap = repeatMode === "all") {
  if (repeatMode === "one" && currentIndex !== -1) {
    loadTrack(currentIndex, true);
    return;
  }

  if (shuffleEnabled && shufflePosition + 1 >= shuffleOrder.length && allowWrap && playlist.length > 1) {
    updateShuffleOrder();
    const nextIndex = shuffleOrder[1];
    loadTrack(nextIndex, true);
    return;
  }

  const nextIndex = getNextTrackIndex(allowWrap);
  if (nextIndex !== -1) {
    loadTrack(nextIndex, true);
  }
}

function playPrevious() {
  if (!youtubeMode && activeMedia.currentTime > 3) {
    activeMedia.currentTime = 0;
    return;
  }

  const previousIndex = getPreviousTrackIndex();
  if (previousIndex !== -1) {
    loadTrack(previousIndex, true);
  }
}

function updateTimeline() {
  const duration = activeMedia.duration;
  if (!Number.isFinite(duration)) return;

  seekBar.max = String(duration);
  seekBar.value = String(activeMedia.currentTime);
  currentTimeDisplay.textContent = formatDuration(activeMedia.currentTime);
  durationDisplay.textContent = formatDuration(duration);
  updateTransportControls();
}

function updateVolumeControl() {
  playerVolume = activeMedia.volume;
  playerMuted = activeMedia.muted;
  volumeSlider.value = String(activeMedia.volume);
  volumeSlider.setAttribute("aria-valuetext", `${Math.round(activeMedia.volume * 100)}%`);
  const isMuted = activeMedia.muted || activeMedia.volume === 0;
  volumeMuteButton.classList.toggle("is-muted", isMuted);
  volumeMuteButton.setAttribute("aria-label", isMuted ? "Unmute" : "Mute");
  volumeMuteButton.title = isMuted ? "Unmute" : "Mute";
  if (!activeMedia.muted && activeMedia.volume > 0) {
    lastVolume = activeMedia.volume;
  }
}

function togglePlayback() {
  if (currentIndex === -1) return;

  if (youtubeMode) {
    if (!youtubePlayerApiReady) return;
    if (youtubePlayerApi.getPlayerState() === window.YT.PlayerState.PLAYING) {
      youtubePlayerApi.pauseVideo();
    } else {
      youtubePlayerApi.playVideo();
    }
    return;
  }

  if (activeMedia.paused) {
    const playback = activeMedia.play();
    if (playback) {
      playback.catch(() => {
        setStatus("Playback couldn’t start. Try playing this video again.");
      });
    }
  } else {
    activeMedia.pause();
  }
}

function toggleFullscreen() {
  if (document.fullscreenElement === dropZone) {
    document.exitFullscreen().catch(() => {
      setStatus("Couldn’t exit fullscreen. Try again.");
    });
    return;
  }

  if (typeof dropZone.requestFullscreen !== "function") {
    setStatus("Fullscreen isn’t supported by this browser.");
    return;
  }

  dropZone.requestFullscreen().catch(() => {
    setStatus("Couldn’t enter fullscreen. Try again.");
  });
}

fileInput.addEventListener("change", () => {
  const files = Array.from(fileInput.files);
  fileInput.value = "";
  addFiles(files);
});

youtubeForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const videoId = getYouTubeVideoId(youtubeUrlInput.value);
  if (!videoId) {
    setStatus("Enter a valid YouTube video link, such as a watch, youtu.be, Shorts, or embed URL.", true);
    return;
  }
  const index = addYouTubeToPlaylist(videoId);
  if (index !== -1) loadTrack(index, true);
});

youtubeQueueButton.addEventListener("click", () => {
  const videoId = getYouTubeVideoId(youtubeUrlInput.value);
  if (!videoId) {
    setStatus("Enter a valid YouTube video link before adding it to the playlist.", true);
    return;
  }
  queueYouTubeVideo(videoId);
});

chooseButton.addEventListener("click", () => {
  fileInput.click();
});

shuffleButton.addEventListener("click", () => {
  shuffleEnabled = !shuffleEnabled;
  if (shuffleEnabled) {
    updateShuffleOrder();
  }
  updateControls();
});

repeatButton.addEventListener("click", () => {
  repeatMode = repeatMode === "off" ? "all" : repeatMode === "all" ? "one" : "off";
  activeMedia.loop = repeatMode === "one";
  updateControls();
});

playlistToggle.addEventListener("click", () => {
  playlistPanel.hidden = !playlistPanel.hidden;
  updateControls();
});

dropModeToggle.addEventListener("click", () => {
  dropsAddToPlaylist = !dropsAddToPlaylist;
  updateControls();
});

previousButton.addEventListener("click", playPrevious);

playButton.addEventListener("click", () => {
  togglePlayback();
});

nextButton.addEventListener("click", () => {
  playNext();
});

seekBar.addEventListener("input", () => {
  activeMedia.currentTime = Number(seekBar.value);
});

volumeSlider.addEventListener("input", () => {
  activeMedia.volume = Number(volumeSlider.value);
  if (activeMedia.volume > 0) {
    activeMedia.muted = false;
  }
});

volumeMuteButton.addEventListener("click", () => {
  if (activeMedia.muted || activeMedia.volume === 0) {
    if (activeMedia.volume === 0) {
      activeMedia.volume = lastVolume || 1;
    }
    activeMedia.muted = false;
  } else {
    lastVolume = activeMedia.volume;
    activeMedia.muted = true;
  }
});

audioTrackSelect.addEventListener("change", () => {
  selectAudioTrack(audioTrackSelect.value);
});

subtitleTrackSelect.addEventListener("change", () => {
  selectSubtitleTrack(subtitleTrackSelect.value);
});

playlistItems.addEventListener("click", (event) => {
  const removeButton = event.target.closest("button[data-remove-index]");
  if (removeButton) {
    removeTrack(Number(removeButton.dataset.removeIndex));
    return;
  }

  const selectButton = event.target.closest("button[data-index]");
  if (selectButton) {
    loadTrack(Number(selectButton.dataset.index), true);
  }
});

for (const mediaElement of [video, audio]) {
  mediaElement.addEventListener("loadedmetadata", () => {
    if (mediaElement !== activeMedia) return;
    updateTrackControls();
    const track = playlist[currentIndex];
    if (track && track.source !== "youtube" && Number.isFinite(activeMedia.duration)) {
      const kindLabel = track.kind === "audio" ? "Audio" : "Video";
      fileMeta.textContent = `${formatBytes(track.file.size)} · ${formatDuration(activeMedia.duration)} · ${kindLabel}`;
      updateTimeline();
    }
  });

  mediaElement.addEventListener("timeupdate", () => {
    if (mediaElement === activeMedia) updateTimeline();
  });
  mediaElement.addEventListener("durationchange", () => {
    if (mediaElement === activeMedia) updateTimeline();
  });
  mediaElement.addEventListener("play", () => {
    if (mediaElement === activeMedia) updateTransportControls();
  });
  mediaElement.addEventListener("pause", () => {
    if (mediaElement === activeMedia) updateTransportControls();
  });
  mediaElement.addEventListener("volumechange", () => {
    if (mediaElement === activeMedia) updateVolumeControl();
  });
  mediaElement.addEventListener("ended", () => {
    if (mediaElement === activeMedia && !youtubeMode) playNext();
  });
  mediaElement.addEventListener("error", () => {
    if (mediaElement !== activeMedia) return;
    const track = playlist[currentIndex];
    if (!track || track.source === "youtube") return;
    const kindLabel = track && track.kind === "audio" ? "audio" : "video";
    setStatus(`This ${kindLabel} format or codec isn’t supported by your browser. Standalone playback uses browser codecs and can’t convert unsupported formats.`);
  });
}

for (const mediaElement of [video, audio]) {
  addTrackListListeners(mediaElement);
}

dropZone.addEventListener("click", (event) => {
  if (event.detail > 1) {
    window.clearTimeout(stageClickTimeout);
    stageClickTimeout = null;
    return;
  }

  window.clearTimeout(stageClickTimeout);
  stageClickTimeout = window.setTimeout(() => {
    stageClickTimeout = null;
    togglePlayback();
  }, 250);
});

dropZone.addEventListener("dblclick", (event) => {
  event.preventDefault();
  window.clearTimeout(stageClickTimeout);
  stageClickTimeout = null;
  toggleFullscreen();
});

dropZone.addEventListener("dragover", (event) => {
  event.preventDefault();
  dropZone.classList.add("dragging");
});

dropZone.addEventListener("dragleave", (event) => {
  if (!dropZone.contains(event.relatedTarget)) {
    dropZone.classList.remove("dragging");
  }
});

dropZone.addEventListener("drop", (event) => {
  event.preventDefault();
  dropZone.classList.remove("dragging");
  const files = Array.from(event.dataTransfer?.files || []);
  addFiles(files, { replace: !dropsAddToPlaylist, autoplay: !dropsAddToPlaylist });
});

playlistPanel.addEventListener("dragover", (event) => {
  event.preventDefault();
  playlistPanel.classList.add("dragging");
});

playlistPanel.addEventListener("dragleave", (event) => {
  if (!playlistPanel.contains(event.relatedTarget)) {
    playlistPanel.classList.remove("dragging");
  }
});

playlistPanel.addEventListener("drop", (event) => {
  event.preventDefault();
  event.stopPropagation();
  playlistPanel.classList.remove("dragging");
  addFiles(Array.from(event.dataTransfer?.files || []));
});

window.addEventListener("beforeunload", () => {
  for (const track of playlist) {
    if (track.source !== "youtube") URL.revokeObjectURL(track.url);
  }
});

updateVolumeControl();
updateControls();
