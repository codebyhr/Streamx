const videosList = document.querySelector("#videos-list");
const homePage = document.querySelector("#home");
const videosPage = document.querySelector("#videos-page");
const videoDetailPage = document.querySelector("#video-detail-page");
const videoDetailPoster = document.querySelector("#video-detail-poster");
const videoDetailTitle = document.querySelector("#video-detail-title");
const videoDetailAuthor = document.querySelector("#video-detail-author");
const videoDetailAgeRating = document.querySelector(
  "#video-detail-age-rating",
);
const videoDetailDescription = document.querySelector(
  "#video-detail-description",
);
const videoDetailWatchButton = document.querySelector("#video-detail-watch");
const videoDetailWatchlistButton = document.querySelector(
  "#video-detail-watchlist",
);
const videoDetailPlayer = document.querySelector("#video-detail-player");
const videoRelatedList = document.querySelector("#video-related-list");
const watchGate = document.querySelector("#watch-gate");
const heroActionButton = document.querySelector("#hero-action-button");
const gateLoginButton = document.querySelector("#gate-login-button");
const catalogNavLink = document.querySelector("#catalog-nav-link");
const watchlistNavLink = document.querySelector("#watchlist-nav-link");
const watchlistPage = document.querySelector("#watchlist-page");
const watchlistList = document.querySelector("#watchlist-list");
const watchlistEmpty = document.querySelector("#watchlist-empty");
const searchInput = document.querySelector("#video-search-input");
const clearSearchButton = document.querySelector("#clear-video-search");
const videosSearchEmpty = document.querySelector("#videos-search-empty");
const previousVideosButton = document.querySelector("#previous-videos");
const nextVideosButton = document.querySelector("#next-videos");
const addVideoButton = document.querySelector("#add-video-button");
const addVideoDialog = document.querySelector("#add-video-dialog");
const addVideoForm = document.querySelector("#add-video-form");
const newVideoTitle = document.querySelector("#new-video-title");
const newVideoDescription = document.querySelector("#new-video-description");
const newVideoAgeRating = document.querySelector("#new-video-age-rating");
const newVideoFile = document.querySelector("#new-video-file");
const newVideoPoster = document.querySelector("#new-video-poster");
const posterPreview = document.querySelector("#poster-preview");
const videoUploadProgress = document.querySelector("#video-upload-progress");
const videoUploadStatus = document.querySelector("#video-upload-status");
const submitAddVideoButton = document.querySelector("#submit-add-video");
const cancelAddVideoButton = document.querySelector("#cancel-add-video");
const accountSummary = document.querySelector("#account-summary");
const accountInfoBar = document.querySelector("#account-info-bar");
const accountInfoName = document.querySelector("#account-info-name");
const accountInfoEmail = document.querySelector("#account-info-email");
const accountStatus = document.querySelector("#account-status");
const accountFields = document.querySelector(".account-fields");
const signInButton = document.querySelector("#sign-in-button");
const signUpButton = document.querySelector("#sign-up-button");
const signOutButton = document.querySelector("#sign-out-button");
const newRecoveryCodeButton = document.querySelector(
  "#new-recovery-code-button",
);
const recoveryCodeResult = document.querySelector(
  "#recovery-code-result",
);
const recoveryCode = document.querySelector("#recovery-code");
const recoveryForm = document.querySelector("#password-recovery-form");
const accountPanel = document.querySelector(".account-panel");
const accountEmail = document.querySelector("#account-email");
const accountPassword = document.querySelector("#account-password");
const accountName = document.querySelector("#account-name");
const installAppButton = document.querySelector("#install-app-button");
const videoUploadAllowedEmail = "hendrikbrouns2@hotmail.com";
const maxVideoSize = 1024 * 1024 * 1024;
const maxPosterSize = 5 * 1024 * 1024;
const allowedAgeRatings = ["AL", "6", "9", "12", "16", "18"];
const posterMimeTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};
const configuredUrl = window.STREAMX_SUPABASE_CONFIG?.url?.trim();
const configuredKey = window.STREAMX_SUPABASE_CONFIG?.anonKey?.trim();
const supabaseClient =
  configuredUrl && configuredKey && window.supabase?.createClient
    ? window.supabase.createClient(configuredUrl, configuredKey)
    : null;
let currentUser = null;
let currentDetailVideo = null;
let saveActivePlaybackPosition = () => {};
const videoCards = [];
const renderedUploadedVideoIds = new Set();
const watchlistVideoIds = new Set();
const playbackSyncQueues = new Map();
let installPromptEvent = null;

function normalizeSearchText(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("nl")
    .trim();
}

function formatPlaybackTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const totalSeconds = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = String(totalSeconds % 60).padStart(2, "0");
  if (minutes < 60) return `${minutes}:${remainingSeconds}`;
  const hours = Math.floor(minutes / 60);
  return `${hours}:${String(minutes % 60).padStart(2, "0")}:${remainingSeconds}`;
}

function formatAgeRating(ageRating) {
  return ageRating === "AL" ? "AL" : `${ageRating}+`;
}

function getPlaybackProgressKey(videoId) {
  if (!currentUser?.id || !videoId) return null;
  return `streamx-playback-v1:${currentUser.id}:${videoId}`;
}

function readPlaybackProgress(videoId) {
  const key = getPlaybackProgressKey(videoId);
  if (!key) return null;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || "null");
    if (
      !saved ||
      !Number.isFinite(saved.currentTime) ||
      !Number.isFinite(saved.duration) ||
      saved.currentTime <= 0 ||
      saved.duration <= 0
    ) {
      return null;
    }
    return {
      currentTime: saved.currentTime,
      duration: saved.duration,
      updatedAt: Number.isFinite(saved.updatedAt) ? saved.updatedAt : 0,
    };
  } catch (error) {
    console.warn("Kijkvoortgang lezen is mislukt.", error);
    return null;
  }
}

function hasResumablePlaybackProgress(progress) {
  return Boolean(
    progress &&
      Number.isFinite(progress.currentTime) &&
      Number.isFinite(progress.duration) &&
      progress.currentTime > 0 &&
      progress.duration > progress.currentTime + 5,
  );
}

function storePlaybackProgress(videoId, progress) {
  const key = getPlaybackProgressKey(videoId);
  if (!key) return;
  try {
    localStorage.setItem(key, JSON.stringify(progress));
  } catch (error) {
    console.warn("Kijkvoortgang opslaan is mislukt.", error);
  }
}

function queuePlaybackSync(videoId, message, operation, onSuccess = () => {}) {
  if (!supabaseClient || !currentUser) return;
  const userId = currentUser.id;
  const queueKey = `${userId}:${videoId}`;
  const previous = playbackSyncQueues.get(queueKey) || Promise.resolve();
  let queued;
  queued = previous
    .catch(() => {})
    .then(async () => {
      if (currentUser?.id !== userId) return;
      const { data, error } = await operation(userId);
      if (error) throw new Error(error.message);
      onSuccess(data);
    })
    .catch((error) => {
      if (currentUser?.id === userId) {
        setAccountStatus(
          `${message} mislukt: ${error.message || "onbekende fout."}`,
          true,
        );
      }
    })
    .finally(() => {
      if (playbackSyncQueues.get(queueKey) === queued) {
        playbackSyncQueues.delete(queueKey);
      }
    });
  playbackSyncQueues.set(queueKey, queued);
}

function syncPlaybackProgress(videoId, progress) {
  const progressToSync = { ...progress };
  queuePlaybackSync(
    videoId,
    "Kijkvoortgang synchroniseren",
    (userId) =>
      supabaseClient
        .from("video_watch_progress")
        .upsert(
          {
            user_id: userId,
            video_id: videoId,
            position_seconds: progressToSync.currentTime,
            duration_seconds: progressToSync.duration,
          },
          { onConflict: "user_id,video_id" },
        )
        .select("updated_at")
        .single(),
    (data) => {
      const serverUpdatedAt = Date.parse(data?.updated_at);
      const current = readPlaybackProgress(videoId);
      if (
        Number.isFinite(serverUpdatedAt) &&
        current?.updatedAt <= progressToSync.updatedAt
      ) {
        storePlaybackProgress(videoId, {
          ...progressToSync,
          updatedAt: serverUpdatedAt,
        });
      }
    },
  );
}

function deleteRemotePlaybackProgress(videoId) {
  queuePlaybackSync(
    videoId,
    "Kijkvoortgang verwijderen",
    (userId) =>
      supabaseClient
        .from("video_watch_progress")
        .delete()
        .eq("user_id", userId)
        .eq("video_id", videoId),
  );
}

function removePlaybackProgress(videoId) {
  const key = getPlaybackProgressKey(videoId);
  if (!key) return;
  let hadSavedProgress = false;
  try {
    hadSavedProgress = localStorage.getItem(key) !== null;
    localStorage.removeItem(key);
  } catch (error) {
    console.warn("Kijkvoortgang wissen is mislukt.", error);
  }
  if (hadSavedProgress) deleteRemotePlaybackProgress(videoId);
}

function updateDetailWatchButton(currentTime, duration) {
  if (!currentDetailVideo) return;
  if (
    Number.isFinite(currentTime) &&
    Number.isFinite(duration) &&
    currentTime > 5 &&
    currentTime < duration - 5
  ) {
    videoDetailWatchButton.textContent =
      `Kijk verder vanaf ${formatPlaybackTime(currentTime)}`;
    return;
  }
  videoDetailWatchButton.textContent = "Afspelen";
}

function updateVideoCardResume(videoId, currentTime, duration) {
  const card = videoCards.find(({ video }) => video.id === videoId)?.card;
  const label = card?.querySelector(".video-card-resume");
  if (!label) return;
  if (
    Number.isFinite(currentTime) &&
    Number.isFinite(duration) &&
    currentTime > 5 &&
    currentTime < duration - 5
  ) {
    label.textContent =
      `Verder kijken vanaf ${formatPlaybackTime(currentTime)}`;
    label.hidden = false;
  } else {
    label.hidden = true;
  }
}

function refreshDetailWatchButton() {
  const saved = currentDetailVideo
    ? readPlaybackProgress(currentDetailVideo.id)
    : null;
  if (saved && saved.currentTime < saved.duration - 5) {
    updateDetailWatchButton(saved.currentTime, saved.duration);
  } else {
    updateDetailWatchButton(0, 0);
  }
}

function updateDetailWatchlistButton() {
  if (!currentDetailVideo) return;
  const isSaved = watchlistVideoIds.has(currentDetailVideo.id);
  videoDetailWatchlistButton.textContent = isSaved
    ? "✓ In mijn lijst"
    : "＋ Mijn lijst";
  videoDetailWatchlistButton.setAttribute("aria-pressed", String(isSaved));
}

function updateWatchlistButtons(videoId) {
  const isSaved = watchlistVideoIds.has(videoId);
  for (const button of document.querySelectorAll(".video-watchlist-toggle")) {
    if (button.dataset.videoId !== videoId) continue;
    button.textContent = isSaved ? "✓ In mijn lijst" : "＋ Mijn lijst";
    button.setAttribute("aria-pressed", String(isSaved));
  }
  if (currentDetailVideo?.id === videoId) updateDetailWatchlistButton();
}

function renderWatchlist() {
  const savedVideos = videoCards.filter(({ video }) =>
    watchlistVideoIds.has(video.id)
  );
  watchlistList.replaceChildren();
  for (const { video } of savedVideos) {
    watchlistList.append(createVideoCard(video));
  }
  watchlistEmpty.hidden = savedVideos.length > 0;
}

async function toggleVideoWatchlist(videoId, button) {
  if (!supabaseClient || !currentUser) return;
  const userId = currentUser.id;
  const shouldSave = !watchlistVideoIds.has(videoId);
  button.disabled = true;
  try {
    const result = shouldSave
      ? await supabaseClient
        .from("video_watchlist")
        .upsert(
          { user_id: userId, video_id: videoId },
          { onConflict: "user_id,video_id" },
        )
      : await supabaseClient
        .from("video_watchlist")
        .delete()
        .eq("user_id", userId)
        .eq("video_id", videoId);
    if (result.error) throw new Error(result.error.message);
    if (currentUser?.id !== userId) return;
    if (shouldSave) {
      watchlistVideoIds.add(videoId);
    } else {
      watchlistVideoIds.delete(videoId);
    }
    updateWatchlistButtons(videoId);
    renderWatchlist();
    setAccountStatus(
      shouldSave ? "Video toegevoegd aan je lijst." : "Video verwijderd uit je lijst.",
    );
  } catch (error) {
    setAccountStatus(
      `Mijn lijst bijwerken mislukt: ${error.message || "onbekende fout."}`,
      true,
    );
  } finally {
    button.disabled = false;
  }
}

function filterVideos() {
  const query = normalizeSearchText(searchInput.value);
  clearSearchButton.hidden = !query;

  const visibleVideoCount = videoCards.reduce((count, item) => {
    const matches = normalizeSearchText(
      `${item.video.title} ${item.video.description || ""} ${item.video.year || ""}`,
    ).includes(query);
    item.card.hidden = !matches;
    return count + Number(matches);
  }, 0);
  videosSearchEmpty.hidden = query.length === 0 || visibleVideoCount > 0;
  updateVideoCarouselControls();
}

function updateVideoCarouselControls() {
  const maxScroll = videosList.scrollWidth - videosList.clientWidth;
  const canScroll = maxScroll > 2;
  previousVideosButton.hidden = !canScroll || videosList.scrollLeft <= 2;
  nextVideosButton.hidden =
    !canScroll || videosList.scrollLeft >= maxScroll - 2;
}

function scrollVideoCarousel(direction) {
  videosList.scrollBy({
    left: direction * Math.max(videosList.clientWidth * 0.8, 240),
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
  });
}

previousVideosButton.addEventListener("click", () => scrollVideoCarousel(-1));
nextVideosButton.addEventListener("click", () => scrollVideoCarousel(1));
videosList.addEventListener("scroll", updateVideoCarouselControls, {
  passive: true,
});
window.addEventListener("resize", updateVideoCarouselControls);

function createVideoPlayer(video, sourceUrl) {
  const player = document.createElement("div");
  player.className = "video-player";

  const media = document.createElement("video");
  media.className = "video-frame";
  media.playsInline = true;
  media.preload = "none";
  media.src = sourceUrl;
  if (typeof video.poster_url === "string" && video.poster_url) {
    media.poster = video.poster_url;
  }
  media.setAttribute("aria-label", video.title);

  const controls = document.createElement("div");
  controls.className = "video-controls";

  const playButton = document.createElement("button");
  playButton.className = "video-control-button video-play-button";
  playButton.type = "button";
  playButton.textContent = "▶";
  playButton.setAttribute("aria-label", "Afspelen");

  const rewindButton = document.createElement("button");
  rewindButton.className =
    "video-control-button video-skip-button video-rewind-button";
  rewindButton.type = "button";
  rewindButton.textContent = "−10s";
  rewindButton.setAttribute("aria-label", "10 seconden terug");
  rewindButton.title = "10 seconden terug";

  const progress = document.createElement("input");
  progress.className = "video-progress";
  progress.type = "range";
  progress.min = "0";
  progress.max = "1000";
  progress.value = "0";
  progress.setAttribute("aria-label", "Voortgang video");

  const forwardButton = document.createElement("button");
  forwardButton.className =
    "video-control-button video-skip-button video-forward-button";
  forwardButton.type = "button";
  forwardButton.textContent = "+10s";
  forwardButton.setAttribute("aria-label", "10 seconden verder");
  forwardButton.title = "10 seconden verder";

  const timeLabel = document.createElement("span");
  timeLabel.className = "video-time";
  timeLabel.textContent = "0:00 / 0:00";

  const fullscreenButton = document.createElement("button");
  fullscreenButton.className =
    "video-control-button video-fullscreen-button";
  fullscreenButton.type = "button";
  fullscreenButton.textContent = "⛶";
  fullscreenButton.setAttribute("aria-label", "Volledig scherm");
  fullscreenButton.title = "Volledig scherm";

  const status = document.createElement("p");
  status.className = "video-player-status";
  status.setAttribute("role", "status");
  status.hidden = true;
  let videoFullscreen = false;
  let controlsHideTimer = 0;
  let lastPointerType = "";
  let progressAnimationFrame = 0;
  let lastProgressSaveAt = 0;
  let lastRemoteProgressSaveAt = 0;

  function updateControls() {
    const hasDuration =
      Number.isFinite(media.duration) && media.duration > 0;
    playButton.textContent = media.paused ? "▶" : "Ⅱ";
    playButton.setAttribute(
      "aria-label",
      media.paused ? "Afspelen" : "Pauzeren",
    );
    rewindButton.disabled = !hasDuration;
    forwardButton.disabled = !hasDuration;
    progress.disabled = !hasDuration;
    if (hasDuration) {
      const progressValue = Math.round(
        (media.currentTime / media.duration) * 1000,
      );
      progress.value = String(progressValue);
      progress.style.setProperty("--progress", `${progressValue / 10}%`);
    } else {
      progress.style.setProperty("--progress", "0%");
    }
    timeLabel.textContent = `${formatPlaybackTime(media.currentTime)} / ${formatPlaybackTime(media.duration)}`;
  }

  function savePlaybackProgress(force = false) {
    const duration = media.duration;
    const currentTime = media.currentTime;
    if (!Number.isFinite(duration) || duration <= 0) return;

    updateDetailWatchButton(currentTime, duration);
    if (media.ended || currentTime <= 0 || duration - currentTime <= 5) {
      removePlaybackProgress(video.id);
      updateVideoCardResume(video.id, 0, 0);
      return;
    }
    updateVideoCardResume(video.id, currentTime, duration);
    const now = Date.now();
    if (!force && now - lastProgressSaveAt < 5000) return;
    if (!getPlaybackProgressKey(video.id)) return;
    lastProgressSaveAt = now;
    const savedProgress = { currentTime, duration, updatedAt: now };
    storePlaybackProgress(video.id, savedProgress);
    if (force || now - lastRemoteProgressSaveAt >= 15000) {
      lastRemoteProgressSaveAt = now;
      syncPlaybackProgress(video.id, savedProgress);
    }
  }

  function updatePlaybackProgress() {
    updateControls();
    if (!media.paused && !media.ended) {
      progressAnimationFrame = window.requestAnimationFrame(
        updatePlaybackProgress,
      );
    } else {
      progressAnimationFrame = 0;
    }
  }

  function stopPlaybackProgress() {
    if (progressAnimationFrame) {
      window.cancelAnimationFrame(progressAnimationFrame);
      progressAnimationFrame = 0;
    }
  }

  function seekBy(seconds) {
    if (!Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime = Math.min(
      media.duration,
      Math.max(0, media.currentTime + seconds),
    );
  }

  function isFullscreen() {
    return document.fullscreenElement === player || videoFullscreen;
  }

  function clearControlsHideTimer() {
    window.clearTimeout(controlsHideTimer);
    controlsHideTimer = 0;
  }

  function showControls(autoHide = false) {
    clearControlsHideTimer();
    player.classList.remove("is-controls-hidden");
    player.classList.add("is-controls-visible");
    if (autoHide && isFullscreen() && lastPointerType === "mouse") {
      controlsHideTimer = window.setTimeout(() => {
        player.classList.remove("is-controls-visible");
        player.classList.add("is-controls-hidden");
      }, 2400);
    }
  }

  function hideControls() {
    clearControlsHideTimer();
    player.classList.remove("is-controls-visible");
    player.classList.toggle("is-controls-hidden", isFullscreen());
  }

  function updateFullscreenButton() {
    const fullscreen = isFullscreen();
    const label = fullscreen ? "Volledig scherm verlaten" : "Volledig scherm";
    fullscreenButton.setAttribute("aria-label", label);
    fullscreenButton.title = label;
    if (fullscreen) {
      showControls(lastPointerType === "mouse");
    } else {
      clearControlsHideTimer();
      player.classList.remove("is-controls-visible", "is-controls-hidden");
    }
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement === player) {
        await document.exitFullscreen();
      } else if (videoFullscreen && media.webkitExitFullscreen) {
        media.webkitExitFullscreen();
      } else if (player.requestFullscreen) {
        await player.requestFullscreen();
      } else if (media.webkitEnterFullscreen) {
        media.webkitEnterFullscreen();
      } else {
        throw new Error("Fullscreen is niet beschikbaar.");
      }
    } catch {
      status.textContent = "Volledig scherm openen is niet gelukt.";
      status.hidden = false;
    }
  }

  playButton.addEventListener("click", () => {
    if (media.paused) {
      media.play().catch(() => {
        status.textContent = "Deze video kan niet worden afgespeeld.";
        status.hidden = false;
      });
    } else {
      media.pause();
    }
  });
  rewindButton.addEventListener("click", () => seekBy(-10));
  forwardButton.addEventListener("click", () => seekBy(10));
  fullscreenButton.addEventListener("click", toggleFullscreen);
  player.addEventListener("fullscreenchange", updateFullscreenButton);
  player.addEventListener("pointerdown", (event) => {
    lastPointerType = event.pointerType;
  });
  player.addEventListener("pointerenter", (event) => {
    lastPointerType = event.pointerType;
    if (event.pointerType === "mouse") showControls();
  });
  player.addEventListener("pointermove", (event) => {
    lastPointerType = event.pointerType;
    if (event.pointerType === "mouse") showControls(true);
  });
  player.addEventListener("pointerleave", (event) => {
    lastPointerType = event.pointerType;
    if (event.pointerType === "mouse") {
      const focusedElement = document.activeElement;
      if (
        player.contains(focusedElement) &&
        typeof focusedElement.blur === "function"
      ) {
        focusedElement.blur();
      }
      hideControls();
    }
  });
  player.addEventListener("focusin", () => {
    showControls(isFullscreen());
  });
  player.addEventListener("keydown", () => {
    showControls(isFullscreen());
  });
  media.addEventListener("webkitbeginfullscreen", () => {
    videoFullscreen = true;
    updateFullscreenButton();
  });
  media.addEventListener("webkitendfullscreen", () => {
    videoFullscreen = false;
    updateFullscreenButton();
  });
  progress.addEventListener("input", () => {
    if (!Number.isFinite(media.duration) || media.duration <= 0) return;
    media.currentTime =
      (Number(progress.value) / 1000) * media.duration;
    progress.style.setProperty(
      "--progress",
      `${Number(progress.value) / 10}%`,
    );
  });
  for (const eventName of [
    "durationchange",
    "loadedmetadata",
    "timeupdate",
    "play",
    "pause",
    "ended",
  ]) {
    media.addEventListener(eventName, updateControls);
  }
  media.addEventListener("play", () => {
    if (!progressAnimationFrame) {
      progressAnimationFrame = window.requestAnimationFrame(
        updatePlaybackProgress,
      );
    }
  });
  media.addEventListener("pause", stopPlaybackProgress);
  media.addEventListener("ended", stopPlaybackProgress);
  media.addEventListener("timeupdate", () => savePlaybackProgress());
  media.addEventListener("pause", () => savePlaybackProgress(true));
  media.addEventListener("ended", () => {
    removePlaybackProgress(video.id);
    updateDetailWatchButton(0, 0);
    updateVideoCardResume(video.id, 0, 0);
  });
  media.addEventListener("error", () => {
    status.textContent = "Deze video kan niet worden geladen.";
    status.hidden = false;
  });

  controls.append(
    playButton,
    rewindButton,
    progress,
    forwardButton,
    timeLabel,
    fullscreenButton,
  );
  player.append(media, controls, status);
  saveActivePlaybackPosition = () => savePlaybackProgress(true);
  updateControls();
  return player;
}

function setAccountStatus(message, isError = false) {
  accountStatus.textContent = message;
  accountStatus.dataset.error = String(isError);
}

function renderAccount(user) {
  const userChanged = currentUser?.id !== user?.id;
  if (userChanged && currentUser?.id) stopDetailPlayback();
  currentUser = user;
  watchGate.hidden = Boolean(user);
  watchlistNavLink.hidden = !user;
  if (userChanged) {
    videoDetailPage.hidden = true;
    watchlistPage.hidden = true;
    homePage.hidden = false;
    videosPage.hidden = !user;
    currentDetailVideo = null;
    watchlistVideoIds.clear();
    watchlistList.replaceChildren();
    videosList.replaceChildren();
    videoCards.length = 0;
    renderedUploadedVideoIds.clear();
  }
  addVideoButton.hidden =
    !user ||
    user.email?.trim().toLowerCase() !== videoUploadAllowedEmail;
  if (user) {
    const displayName =
      user.user_metadata?.display_name ||
      user.email?.split("@")[0] ||
      "Gebruiker";
    accountSummary.textContent = `Account · ${displayName}`;
    accountInfoName.textContent = displayName;
    accountInfoEmail.textContent = user.email || "";
    accountInfoBar.hidden = false;
    accountFields.hidden = true;
    signInButton.hidden = true;
    signUpButton.hidden = true;
    newRecoveryCodeButton.hidden = false;
    signOutButton.hidden = false;
    accountPanel.open = false;
    heroActionButton.textContent = "Naar mijn aanbod";
    setAccountStatus("Je bent ingelogd. Veel kijkplezier!");
  } else {
    if (addVideoDialog.open) addVideoDialog.close();
    currentDetailVideo = null;
    videoDetailPlayer.replaceChildren();
    videoDetailPlayer.hidden = true;
    videoRelatedList.replaceChildren();
    accountSummary.textContent = "Inloggen";
    accountInfoBar.hidden = true;
    accountFields.hidden = false;
    signInButton.hidden = false;
    signUpButton.hidden = false;
    newRecoveryCodeButton.hidden = true;
    signOutButton.hidden = true;
    accountPanel.open = false;
    heroActionButton.textContent = "Inloggen om te kijken";
    videosList.replaceChildren();
    videoCards.length = 0;
    renderedUploadedVideoIds.clear();
    watchlistVideoIds.clear();
    watchlistList.replaceChildren();
  }
}

function openAccountPanel() {
  accountPanel.open = true;
  accountPanel.scrollIntoView({ behavior: "smooth", block: "center" });
  accountEmail.focus({ preventScroll: true });
}

function setVideoUploadStatus(message, isError = false) {
  videoUploadStatus.textContent = message;
  videoUploadStatus.dataset.error = String(isError);
}

function getPosterContentType(file) {
  if (Object.prototype.hasOwnProperty.call(posterMimeTypes, file.type)) {
    return file.type;
  }
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  return null;
}

function clearPosterPreview() {
  if (posterPreview.src.startsWith("blob:")) {
    URL.revokeObjectURL(posterPreview.src);
  }
  posterPreview.removeAttribute("src");
  posterPreview.hidden = true;
}

function uploadPosterAsset(
  functionUrl,
  uploadSessionId,
  accessToken,
  posterFile,
  contentType,
) {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const uploadUrl = new URL(functionUrl);
    uploadUrl.searchParams.set("upload_session_id", uploadSessionId);
    uploadUrl.searchParams.set("asset_type", "poster");
    request.open("POST", uploadUrl.toString());
    request.responseType = "json";
    request.setRequestHeader("Authorization", `Bearer ${accessToken}`);
    request.setRequestHeader("apikey", configuredKey);
    request.setRequestHeader("Content-Type", contentType);
    request.upload.addEventListener("progress", (uploadEvent) => {
      if (!uploadEvent.lengthComputable) return;
      const percentage = Math.round(
        (uploadEvent.loaded / uploadEvent.total) * 100,
      );
      videoUploadProgress.value = percentage;
      setVideoUploadStatus(`Poster uploaden... ${percentage}%`);
    });
    request.addEventListener("load", () => {
      if (request.status < 200 || request.status >= 300) {
        reject(
          new Error(
            request.response?.error ||
              `Poster uploaden mislukt (HTTP ${request.status}).`,
          ),
        );
        return;
      }
      resolve(request.response);
    });
    request.addEventListener("error", () => {
      reject(new Error("Verbinding verbroken tijdens het uploaden van de poster."));
    });
    request.addEventListener("abort", () => {
      reject(new Error("Het uploaden van de poster is afgebroken."));
    });
    request.send(posterFile);
  });
}

function setVideoUploadBusy(isBusy) {
  submitAddVideoButton.disabled = isBusy;
  cancelAddVideoButton.disabled = isBusy;
  signOutButton.disabled = isBusy;
  newVideoTitle.disabled = isBusy;
  newVideoDescription.disabled = isBusy;
  newVideoAgeRating.disabled = isBusy;
  newVideoFile.disabled = isBusy;
  newVideoPoster.disabled = isBusy;
}

addVideoButton.addEventListener("click", () => {
  addVideoForm.reset();
  clearPosterPreview();
  videoUploadProgress.hidden = true;
  videoUploadProgress.value = 0;
  setVideoUploadStatus("");
  addVideoDialog.showModal();
  newVideoTitle.focus();
});

newVideoPoster.addEventListener("change", () => {
  clearPosterPreview();
  const file = newVideoPoster.files[0];
  if (!file) {
    setVideoUploadStatus("");
    return;
  }
  if (!getPosterContentType(file)) {
    setVideoUploadStatus("Kies een JPG-, PNG- of WebP-afbeelding.", true);
    return;
  }
  if (file.size === 0 || file.size > maxPosterSize) {
    setVideoUploadStatus("De poster moet groter zijn dan 0 en maximaal 5 MB.", true);
    return;
  }
  posterPreview.src = URL.createObjectURL(file);
  posterPreview.hidden = false;
  setVideoUploadStatus("");
});

addVideoDialog.addEventListener("close", clearPosterPreview);

cancelAddVideoButton.addEventListener("click", () => {
  if (!submitAddVideoButton.disabled) addVideoDialog.close();
});

addVideoDialog.addEventListener("cancel", (event) => {
  if (submitAddVideoButton.disabled) event.preventDefault();
});

addVideoForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const file = newVideoFile.files[0];
  const posterFile = newVideoPoster.files[0] || null;
  const title = newVideoTitle.value.trim();
  const description = newVideoDescription.value.trim();
  const ageRating = newVideoAgeRating.value;

  if (
    !currentUser ||
    currentUser.email?.trim().toLowerCase() !== videoUploadAllowedEmail
  ) {
    setVideoUploadStatus("Dit account heeft geen uploadtoegang.", true);
    return;
  }
  if (!title || title.length > 120) {
    setVideoUploadStatus("Vul een titel van maximaal 120 tekens in.", true);
    return;
  }
  if (!description || description.length > 1000) {
    setVideoUploadStatus(
      "Vul een beschrijving van maximaal 1000 tekens in.",
      true,
    );
    return;
  }
  if (!allowedAgeRatings.includes(ageRating)) {
    setVideoUploadStatus("Kies een leeftijdscategorie voor deze video.", true);
    return;
  }
  if (!file) {
    setVideoUploadStatus("Kies eerst een MP4-bestand.", true);
    return;
  }
  if (!file.name.toLowerCase().endsWith(".mp4")) {
    setVideoUploadStatus("Kies een bestand met de extensie .mp4.", true);
    return;
  }
  if (file.size === 0 || file.size > maxVideoSize) {
    setVideoUploadStatus("Het bestand moet groter zijn dan 0 en maximaal 1 GB.", true);
    return;
  }
  if ((await file.slice(4, 8).text()) !== "ftyp") {
    setVideoUploadStatus("Het gekozen bestand is geen geldige MP4-video.", true);
    return;
  }
  const posterContentType = posterFile
    ? getPosterContentType(posterFile)
    : null;
  if (
    posterFile &&
    (!posterContentType ||
      posterFile.size === 0 ||
      posterFile.size > maxPosterSize)
  ) {
    setVideoUploadStatus(
      "Kies een JPG-, PNG- of WebP-poster van maximaal 5 MB.",
      true,
    );
    return;
  }
  if (!supabaseClient || !configuredUrl || !configuredKey) {
    setVideoUploadStatus("De Supabase-verbinding is niet ingesteld.", true);
    return;
  }

  const { data: sessionData, error: sessionError } =
    await supabaseClient.auth.getSession();
  if (sessionError || !sessionData.session?.access_token) {
    setVideoUploadStatus(
      `Je inlogsessie kon niet worden gecontroleerd: ${sessionError?.message || "log opnieuw in."}`,
      true,
    );
    return;
  }

  const functionUrl = `${configuredUrl.replace(/\/+$/, "")}/functions/v1/create-github-release`;
  const request = new XMLHttpRequest();
  setVideoUploadBusy(true);
  videoUploadProgress.hidden = false;
  videoUploadProgress.value = 0;
  setVideoUploadStatus("GitHub Release voorbereiden...");

  try {
    const { data: releaseData, error: releaseError } =
      await supabaseClient.functions.invoke("create-github-release", {
        body: { title, description, age_rating: ageRating },
      });
    if (releaseError || !releaseData?.upload_session_id) {
      throw new Error(
        releaseData?.error ||
          releaseError?.message ||
          "De GitHub Release-upload kon niet worden voorbereid.",
      );
    }

    if (posterFile && posterContentType) {
      setVideoUploadStatus("Poster uploaden...");
      await uploadPosterAsset(
        functionUrl,
        releaseData.upload_session_id,
        sessionData.session.access_token,
        posterFile,
        posterContentType,
      );
    }

    const uploadUrl = new URL(functionUrl);
    uploadUrl.searchParams.set(
      "upload_session_id",
      releaseData.upload_session_id,
    );
    const result = await new Promise((resolve, reject) => {
      request.open("POST", uploadUrl.toString());
      request.responseType = "json";
      request.setRequestHeader(
        "Authorization",
        `Bearer ${sessionData.session.access_token}`,
      );
      request.setRequestHeader("apikey", configuredKey);
      request.setRequestHeader("Content-Type", "video/mp4");
      request.upload.addEventListener("progress", (uploadEvent) => {
        if (!uploadEvent.lengthComputable) return;
        const percentage = Math.round(
          (uploadEvent.loaded / uploadEvent.total) * 100,
        );
        videoUploadProgress.value = percentage;
        setVideoUploadStatus(
          `Uploaden naar GitHub Releases... ${percentage}%`,
        );
      });
      request.addEventListener("load", () => {
        if (request.status < 200 || request.status >= 300) {
          reject(
            new Error(
              request.response?.error ||
                `Upload mislukt (HTTP ${request.status}).`,
            ),
          );
          return;
        }
        resolve(request.response);
      });
      request.addEventListener("error", () => {
        reject(new Error("Verbinding verbroken tijdens het uploaden."));
      });
      request.addEventListener("abort", () => {
        reject(new Error("De upload is afgebroken."));
      });
      request.send(file);
    });

    if (!result?.video) {
      throw new Error(
        "De upload is voltooid, maar de server heeft de video niet in Supabase geregistreerd.",
      );
    }
    renderUploadedVideo(result.video);
    addVideoForm.reset();
    addVideoDialog.close();
    setAccountStatus("Video toegevoegd aan je aanbod.");
  } catch (error) {
    setVideoUploadStatus(
      error.message || "De video kon niet worden toegevoegd.",
      true,
    );
  } finally {
    setVideoUploadBusy(false);
  }
});

async function createRecoveryCode() {
  if (!supabaseClient || !currentUser) {
    setAccountStatus("Log in om een herstelcode te maken.", true);
    return;
  }

  newRecoveryCodeButton.disabled = true;
  recoveryCodeResult.hidden = true;
  setAccountStatus("Herstelcode wordt gemaakt...");
  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "create-recovery-code",
    );
    if (error || !data?.code) {
      setAccountStatus(
        `Herstelcode maken mislukt: ${error?.message || "onverwacht antwoord van de server."}`,
        true,
      );
      return;
    }

    recoveryCode.textContent = data.code;
    recoveryCodeResult.hidden = false;
    setAccountStatus(
      "Bewaar de herstelcode nu. Om een nieuwe te maken, wordt deze code ongeldig.",
    );
  } catch (error) {
    setAccountStatus(`Herstelcode maken mislukt: ${error.message}`, true);
  } finally {
    newRecoveryCodeButton.disabled = false;
  }
}

function renderUploadedVideo(record) {
  const item = {
    id: record.id,
    title: record.title,
    description:
      typeof record.description === "string" ? record.description : "",
    age_rating: allowedAgeRatings.includes(record.age_rating)
      ? record.age_rating
      : "AL",
    type: record.type,
    video_url: record.video_url,
    poster_url: record.poster_url,
    author_name: record.author_name,
    user_id: record.user_id,
  };
  if (
    !currentUser ||
    renderedUploadedVideoIds.has(item.id) ||
    !item.id ||
    !item.title ||
    !item.video_url ||
    item.type !== "video"
  ) {
    return;
  }
  renderedUploadedVideoIds.add(item.id);

  const card = createVideoCard(item);
  card.id = `video-${item.id}`;
  videosList.append(card);
  videoCards.push({ video: item, card });
  filterVideos();
}

function createVideoCard(item) {
  const card = document.createElement("article");
  card.dataset.title = item.title;
  card.className = "video-card uploaded-video-card";

  const openButton = document.createElement("button");
  openButton.className = "video-card-open";
  openButton.type = "button";
  openButton.setAttribute("aria-label", `Details bekijken: ${item.title}`);
  openButton.addEventListener("click", () => navigateToVideo(item.id));

  if (item.poster_url) {
    const poster = document.createElement("img");
    poster.className = "video-card-poster";
    poster.src = item.poster_url;
    poster.alt = "";
    poster.loading = "lazy";
    openButton.append(poster);
  } else {
    openButton.classList.add("video-card-no-poster");
  }
  const playIcon = document.createElement("span");
  playIcon.className = "video-card-play-icon";
  playIcon.setAttribute("aria-hidden", "true");
  playIcon.textContent = "▶";
  openButton.append(playIcon);

  const title = document.createElement("button");
  title.className = "video-card-title";
  title.type = "button";
  title.textContent = item.title;
  title.addEventListener("click", () => navigateToVideo(item.id));
  const heading = document.createElement("h2");
  const ageRating = document.createElement("span");
  ageRating.className = "video-age-rating";
  ageRating.textContent = formatAgeRating(item.age_rating);
  heading.append(title, ageRating);
  const description = document.createElement("p");
  description.className = "video-card-description";
  description.textContent =
    item.description || "Bekijk de details van deze video.";
  const resumeLabel = document.createElement("p");
  resumeLabel.className = "video-card-resume";
  resumeLabel.hidden = true;
  const watchlistButton = document.createElement("button");
  watchlistButton.className = "secondary-button video-watchlist-toggle";
  watchlistButton.type = "button";
  watchlistButton.dataset.videoId = item.id;
  const isSaved = watchlistVideoIds.has(item.id);
  watchlistButton.textContent = isSaved
    ? "✓ In mijn lijst"
    : "＋ Mijn lijst";
  watchlistButton.setAttribute("aria-pressed", String(isSaved));
  watchlistButton.addEventListener("click", () =>
    toggleVideoWatchlist(item.id, watchlistButton)
  );
  card.append(openButton, heading, description, resumeLabel, watchlistButton);
  updateWatchlistButtons(item.id);

  const savedProgress = readPlaybackProgress(item.id);
  if (
    savedProgress &&
    savedProgress.currentTime < savedProgress.duration - 5
  ) {
    resumeLabel.textContent =
      `Verder kijken vanaf ${formatPlaybackTime(savedProgress.currentTime)}`;
    resumeLabel.hidden = false;
  }
  return card;
}

function navigateToVideo(videoId) {
  const nextHash = `#video/${encodeURIComponent(videoId)}`;
  if (window.location.hash === nextHash) {
    renderPageRoute();
  } else {
    window.location.hash = nextHash;
  }
}

function stopDetailPlayback() {
  const media = videoDetailPlayer.querySelector("video");
  if (media) {
    saveActivePlaybackPosition();
    media.pause();
  }
  saveActivePlaybackPosition = () => {};
  videoDetailPlayer.replaceChildren();
  videoDetailPlayer.hidden = true;
}

function renderVideoDetail(item) {
  if (currentDetailVideo?.id !== item.id) {
    stopDetailPlayback();
  }
  currentDetailVideo = item;
  homePage.hidden = true;
  watchGate.hidden = true;
  videosPage.hidden = true;
  videoDetailPage.hidden = false;
  videoDetailTitle.textContent = item.title;
  videoDetailAuthor.textContent = "Toegevoegd aan Streamx";
  videoDetailAgeRating.textContent = formatAgeRating(item.age_rating);
  videoDetailDescription.textContent =
    item.description || "Voor deze video is nog geen beschrijving toegevoegd.";
  if (item.poster_url) {
    videoDetailPoster.src = item.poster_url;
    videoDetailPoster.hidden = false;
  } else {
    videoDetailPoster.removeAttribute("src");
    videoDetailPoster.hidden = true;
  }
  refreshDetailWatchButton();
  updateDetailWatchlistButton();

  const relatedVideos = videoCards
    .map(({ video }) => video)
    .filter((video) => video.id !== item.id)
    .slice(0, 10);
  videoRelatedList.replaceChildren();
  for (const relatedVideo of relatedVideos) {
    const button = document.createElement("button");
    button.className = "video-related-card";
    button.type = "button";
    button.setAttribute("aria-label", `Details bekijken: ${relatedVideo.title}`);
    button.addEventListener("click", () => navigateToVideo(relatedVideo.id));
    const preview = document.createElement("span");
    preview.className = "video-related-poster";
    if (relatedVideo.poster_url) {
      const poster = document.createElement("img");
      poster.src = relatedVideo.poster_url;
      poster.alt = "";
      poster.loading = "lazy";
      preview.append(poster);
    }
    const title = document.createElement("span");
    title.className = "video-related-title";
    title.textContent = relatedVideo.title;
    button.append(preview, title);
    videoRelatedList.append(button);
  }
}

function renderPageRoute() {
  if (!currentUser) {
    videoDetailPage.hidden = true;
    watchlistPage.hidden = true;
    homePage.hidden = false;
    videosPage.hidden = true;
    return;
  }

  const videoRoute = /^#video\/([0-9a-f-]{36})$/i.exec(window.location.hash);
  const selectedVideo = videoRoute
    ? videoCards.find(({ video }) => video.id === videoRoute[1])?.video
    : null;
  if (selectedVideo) {
    watchlistPage.hidden = true;
    renderVideoDetail(selectedVideo);
    return;
  }

  if (currentDetailVideo || !videoDetailPage.hidden) {
    stopDetailPlayback();
    currentDetailVideo = null;
  }
  if (window.location.hash === "#my-list") {
    videoDetailPage.hidden = true;
    homePage.hidden = true;
    videosPage.hidden = true;
    watchlistPage.hidden = false;
    watchGate.hidden = true;
    renderWatchlist();
    return;
  }
  videoDetailPage.hidden = true;
  watchlistPage.hidden = true;
  homePage.hidden = false;
  videosPage.hidden = false;
  watchGate.hidden = true;
}

function playCurrentDetailVideo() {
  if (!currentDetailVideo) return;
  let player = videoDetailPlayer.querySelector(".video-player");
  if (!player) {
    const video = currentDetailVideo;
    player = createVideoPlayer(video, getVideoPlaybackUrl(video.video_url));
    videoDetailPlayer.replaceChildren(player);
    const media = player.querySelector("video");
    const savedProgress = readPlaybackProgress(video.id);
    if (savedProgress) {
      const restorePosition = () => {
        if (savedProgress.currentTime < media.duration - 5) {
          media.currentTime = savedProgress.currentTime;
        } else {
          removePlaybackProgress(video.id);
        }
      };
      if (media.readyState >= HTMLMediaElement.HAVE_METADATA) {
        restorePosition();
      } else {
        media.addEventListener("loadedmetadata", restorePosition, {
          once: true,
        });
      }
    }
  }
  videoDetailPlayer.hidden = false;
  const media = player.querySelector("video");
  if (media.ended) media.currentTime = 0;
  media.play().catch(() => {
    const status = player.querySelector(".video-player-status");
    status.textContent = "Deze video kan niet worden afgespeeld.";
    status.hidden = false;
  });
  videoDetailPlayer.scrollIntoView({
    behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth",
    block: "center",
  });
}

function getVideoPlaybackUrl(videoUrl) {
  const match =
    /^https:\/\/github\.com\/henkje23\/(?:video-s|viddo)\/releases\/download\/([a-z0-9-]{1,70})\/\1\.mp4$/i.exec(
      videoUrl,
    );
  if (!configuredUrl || !match) return videoUrl;

  const streamUrl = new URL(
    `${configuredUrl.replace(/\/+$/, "")}/functions/v1/create-github-release`,
  );
  streamUrl.searchParams.set("stream", match[1].toLowerCase());
  return streamUrl.toString();
}

async function filterAvailableVideos(videos) {
  const availableVideos = [];
  let availabilityCheckFailed = false;
  const batchSize = 6;

  for (let index = 0; index < videos.length; index += batchSize) {
    const batch = videos.slice(index, index + batchSize);
    const results = await Promise.all(
      batch.map(async (video) => {
        const playbackUrl = getVideoPlaybackUrl(video.video_url);
        if (playbackUrl === video.video_url) {
          return { video, available: true };
        }
        try {
          const response = await fetch(playbackUrl, {
            method: "HEAD",
            cache: "no-store",
          });
          if (
            response.status === 404 &&
            response.headers.get("X-Streamx-Video-Availability") === "missing"
          ) {
            return { video, available: false };
          }
          if (!response.ok) {
            return { video, available: true, checkFailed: true };
          }
          return { video, available: true };
        } catch (error) {
          console.warn(
            `Beschikbaarheid van "${video.title}" controleren is mislukt.`,
            error,
          );
          return { video, available: true, checkFailed: true };
        }
      }),
    );

    for (const result of results) {
      if (result.available) availableVideos.push(result.video);
      if (result.checkFailed) availabilityCheckFailed = true;
    }
  }
  return { videos: availableVideos, availabilityCheckFailed };
}

async function loadUploadedVideos() {
  if (!supabaseClient || !currentUser) return;
  const userId = currentUser.id;
  const { data, error } = await supabaseClient
    .from("videos")
    .select(
      "id, title, description, age_rating, video_url, poster_url, type, author_name, user_id",
    )
    .order("created_at", { ascending: true });
  if (error) {
    setAccountStatus(`Video's laden mislukt: ${error.message}`, true);
    return;
  }
  const availability = await filterAvailableVideos(data);
  if (currentUser?.id !== userId) return;
  await loadPersonalVideoData(availability.videos);
  if (currentUser?.id !== userId) return;
  for (const record of availability.videos) renderUploadedVideo(record);
  renderWatchlist();
  renderPageRoute();
  if (availability.availabilityCheckFailed) {
    setAccountStatus(
      "Niet alle video's konden op GitHub gecontroleerd worden; die blijven voorlopig zichtbaar.",
      true,
    );
  }
}

async function loadPersonalVideoData(videos) {
  const userId = currentUser?.id;
  if (!supabaseClient || !userId) return;
  const [watchlistResult, progressResult] = await Promise.all([
    supabaseClient
      .from("video_watchlist")
      .select("video_id")
      .eq("user_id", userId),
    supabaseClient
      .from("video_watch_progress")
      .select("video_id, position_seconds, duration_seconds, updated_at")
      .eq("user_id", userId),
  ]);
  if (currentUser?.id !== userId) return;

  const errors = [];
  watchlistVideoIds.clear();
  if (watchlistResult.error) {
    errors.push(`Mijn lijst synchroniseren mislukt: ${watchlistResult.error.message}`);
  } else {
    for (const entry of watchlistResult.data) {
      if (typeof entry.video_id === "string") {
        watchlistVideoIds.add(entry.video_id);
      }
    }
  }

  if (progressResult.error) {
    errors.push(
      `Kijkvoortgang synchroniseren mislukt: ${progressResult.error.message}`,
    );
  } else {
    const remoteProgress = new Map(
      progressResult.data.map((entry) => [
        entry.video_id,
        {
          currentTime: entry.position_seconds,
          duration: entry.duration_seconds,
          updatedAt: Date.parse(entry.updated_at) || 0,
        },
      ]),
    );
    for (const video of videos) {
      const local = readPlaybackProgress(video.id);
      const remote = remoteProgress.get(video.id);
      const localCanResume = hasResumablePlaybackProgress(local);
      const remoteCanResume = hasResumablePlaybackProgress(remote);
      if (remoteCanResume) {
        if (!localCanResume || remote.updatedAt >= local.updatedAt) {
          storePlaybackProgress(video.id, remote);
        } else {
          syncPlaybackProgress(video.id, local);
        }
      } else if (localCanResume) {
        syncPlaybackProgress(video.id, local);
      } else if (remote) {
        if (local) removePlaybackProgress(video.id);
        else deleteRemotePlaybackProgress(video.id);
      } else if (local) {
        removePlaybackProgress(video.id);
      }
    }
  }

  setAccountStatus(
    errors.length
      ? errors.join(" ")
      : "Mijn lijst en kijkvoortgang zijn gesynchroniseerd.",
    errors.length > 0,
  );
}

videoDetailWatchButton.addEventListener("click", playCurrentDetailVideo);
videoDetailWatchlistButton.addEventListener("click", () => {
  if (currentDetailVideo) {
    toggleVideoWatchlist(currentDetailVideo.id, videoDetailWatchlistButton);
  }
});
window.addEventListener("hashchange", renderPageRoute);
window.addEventListener("pagehide", () => saveActivePlaybackPosition());

async function loadAuthSession() {
  if (!supabaseClient) {
    accountPanel.open = true;
    setAccountStatus(
      configuredUrl && configuredKey
        ? "De Supabase-client kon niet worden geladen. Controleer je internetverbinding en laad de pagina opnieuw."
        : "Supabase is nog niet ingesteld. Vul de project-URL en publishable/anon key in supabase-config.js in.",
      true,
    );
    return;
  }

  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    setAccountStatus(
      `Inloggen controleren mislukt: ${error.message}`,
      true,
    );
    return;
  }
  renderAccount(data.session?.user ?? null);
  if (!currentUser) return;
  await loadUploadedVideos();
}

async function authenticate(action) {
  if (!supabaseClient) {
    setAccountStatus(
      "Supabase is nog niet ingesteld. Vul eerst supabase-config.js in.",
      true,
    );
    return;
  }

  const email = accountEmail.value.trim();
  const password = accountPassword.value;
  if (!email || !password) {
    setAccountStatus("Vul je e-mailadres en wachtwoord in.", true);
    return;
  }

  setAccountStatus("Even geduld...");
  let result;
  try {
    result =
      action === "sign-in"
        ? await supabaseClient.auth.signInWithPassword({
            email,
            password,
          })
        : await supabaseClient.auth.signUp({
            email,
            password,
            options: {
              data: {
                display_name: (
                  accountName.value.trim() || email.split("@")[0]
                )
                  .slice(0, 40)
                  .trim(),
              },
            },
          });
  } catch (error) {
    setAccountStatus(`Inloggen mislukt: ${error.message}`, true);
    return;
  }
  if (result.error) {
    setAccountStatus(`Inloggen mislukt: ${result.error.message}`, true);
    return;
  }

  if (action === "sign-up" && !result.data.session) {
    setAccountStatus(
      "Account aangemaakt. Bevestig je e-mailadres via de mail.",
    );
    return;
  }

  renderAccount(result.data.user);
  accountPanel.open = false;
  accountPassword.value = "";
  await loadUploadedVideos();
  if (action === "sign-up") {
    accountPanel.open = true;
    await createRecoveryCode();
  }
}

signInButton.addEventListener("click", () => authenticate("sign-in"));
signUpButton.addEventListener("click", () => authenticate("sign-up"));
newRecoveryCodeButton.addEventListener("click", createRecoveryCode);
document
  .querySelector("#copy-recovery-code")
  .addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode.textContent);
      setAccountStatus("Herstelcode gekopieerd. Bewaar hem veilig.");
    } catch {
      setAccountStatus(
        "Kopiëren lukte niet. Selecteer de code en kopieer hem handmatig.",
        true,
      );
    }
  });

recoveryForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!supabaseClient) {
    setAccountStatus(
      "Supabase is nog niet bereikbaar. Probeer het later opnieuw.",
      true,
    );
    return;
  }

  const email = document.querySelector("#recovery-email").value.trim();
  const code = document.querySelector("#recovery-token").value.trim();
  const password = document.querySelector("#recovery-new-password").value;
  if (password.length < 8) {
    setAccountStatus(
      "Je nieuwe wachtwoord moet minimaal 8 tekens hebben.",
      true,
    );
    return;
  }

  const submitButton = document.querySelector("#reset-password-button");
  submitButton.disabled = true;
  setAccountStatus("Wachtwoord wordt hersteld...");
  try {
    const { data, error } = await supabaseClient.functions.invoke(
      "reset-password",
      { body: { email, code, newPassword: password } },
    );
    if (data?.error) {
      setAccountStatus(
        `Wachtwoord herstellen mislukt: ${data.error}`,
        true,
      );
    } else if (error) {
      setAccountStatus(
        `Wachtwoord herstellen mislukt: ${error.message}`,
        true,
      );
    } else {
      recoveryForm.reset();
      recoveryCodeResult.hidden = true;
      setAccountStatus(
        "Wachtwoord gewijzigd. Je kunt nu inloggen met je nieuwe wachtwoord.",
      );
    }
  } catch (error) {
    setAccountStatus(
      `Wachtwoord herstellen mislukt: ${error.message}`,
      true,
    );
  } finally {
    submitButton.disabled = false;
  }
});

signOutButton.addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    setAccountStatus(`Uitloggen mislukt: ${error.message}`, true);
    return;
  }
  renderAccount(null);
  setAccountStatus("Je bent uitgelogd.");
});

if (supabaseClient) {
  supabaseClient.auth.onAuthStateChange((_event, session) => {
    renderAccount(session?.user ?? null);
    window.setTimeout(() => {
      if (session?.user) {
        loadUploadedVideos();
      }
    }, 0);
  });
}

loadAuthSession();

searchInput.addEventListener("input", filterVideos);
clearSearchButton.addEventListener("click", () => {
  searchInput.value = "";
  filterVideos();
  searchInput.focus();
});
document
  .querySelector("#video-search")
  .addEventListener("submit", (event) => {
    event.preventDefault();
    searchInput.focus();
  });

heroActionButton.addEventListener("click", () => {
  if (currentUser) {
    videosPage.scrollIntoView({ behavior: "smooth" });
    return;
  }
  openAccountPanel();
});
gateLoginButton.addEventListener("click", openAccountPanel);
catalogNavLink.addEventListener("click", (event) => {
  if (!currentUser) {
    event.preventDefault();
    openAccountPanel();
  }
});
watchlistNavLink.addEventListener("click", (event) => {
  if (!currentUser) {
    event.preventDefault();
    openAccountPanel();
  }
});

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPromptEvent = event;
  installAppButton.hidden = false;
});
installAppButton.addEventListener("click", async () => {
  if (!installPromptEvent) return;
  await installPromptEvent.prompt();
  await installPromptEvent.userChoice;
  installPromptEvent = null;
  installAppButton.hidden = true;
});
window.addEventListener("appinstalled", () => {
  installPromptEvent = null;
  installAppButton.hidden = true;
});
if (
  "serviceWorker" in navigator &&
  (location.protocol === "https:" || location.hostname === "localhost")
) {
  navigator.serviceWorker.register("./sw.js").catch((error) => {
    console.error(
      "Webapp offline-ondersteuning registreren mislukt.",
      error,
    );
  });
}
