---
"@churchapps/apphelper": patch
---

Notification counts, socket joins and translation loads no longer log an error for requests the browser cancels when the page is left. Clicking Update in the image editor right after picking a photo now saves it instead of doing nothing. The Export button is disabled until its download code has loaded, so an early click is no longer lost.
