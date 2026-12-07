---
"@churchapps/apphelper": patch
"@churchapps/apihelper": patch
"@churchapps/helpers": patch
---

Trim unused and replaceable dependencies (apphelper drops unused runtime deps @mui/lab, axios, date-fns, flexsearch, jwt-decode, react-dnd-html5-backend, react-google-charts, react-to-print; build scripts no longer use rimraf, npm-run-all2 or copyfiles)
