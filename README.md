# Frame media player

## Publish as a website

Frame is a static website; it has no build step, backend, package installation, or runtime requirement for visitors. Upload `index.html`, `app.js`, and `styles.css` together to any static web host, such as GitHub Pages, Netlify, or Vercel, and serve the site over HTTPS. Visitors can then play local media in their browser or paste a YouTube link; they do not need to run Node or start a local server.

The YouTube iframe uses `referrerpolicy="strict-origin-when-cross-origin"` to send the site's origin to YouTube, as required for embedded playback. The official YouTube IFrame Player API is loaded to display video titles and play queued links. If your host applies a Content Security Policy, allow scripts from `https://www.youtube.com` and frames from `https://www.youtube-nocookie.com`. Some videos prohibit embedding or may be unavailable in the viewer's region.

Use **Add to playlist** to add YouTube links to the same playlist as local media. Played YouTube videos stay in the playlist. Shuffle and repeat apply to both local files and YouTube links; videos advance through the mixed playlist when playback ends. Drag media directly onto the playlist to add it without replacing the current item. YouTube controls its own cross-origin “More videos” links, so Frame cannot prevent those links from opening YouTube separately. Paste those links into the player to add them to the playlist and play them in Frame.

## Open local media directly

Open `index.html` directly in a modern browser to play local media without a server or internet connection. YouTube embeds cannot play from a `file://` page because it has no HTTP Referer. For an optional local website preview, run `node server.js` from this folder and open `http://127.0.0.1:4173/`; this is only for local testing and is not required when the site is published.

The player uses the media codecs and embedded-track APIs provided by the browser. Audio-track switching is available only in browsers that expose multiple audio tracks; subtitle switching depends on the browser exposing embedded text tracks.

Unsupported codecs cannot be converted in standalone mode. For example, EAC3 playback depends on native browser/OS codec support. Blu-ray discs/ISOs must be ripped first; DRM-protected media is not supported.
