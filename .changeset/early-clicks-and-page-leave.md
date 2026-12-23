---
"@churchapps/apphelper": patch
---

Notification counts, socket joins and translation loads no longer log an error for requests the browser cancels when the page is left. Update in the image editor is disabled until the photo has loaded, so an early click can no longer delete the saved photo, and it always saves the crop as shown. The Export button is disabled until its download code has loaded, so an early click is no longer lost.
