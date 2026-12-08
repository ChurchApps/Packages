---
"@churchapps/apihelper": patch
---

Declare `@aws-sdk/client-cloudwatch-logs` as a dependency. LoggingHelper uses winston-cloudwatch, which needs it as a peer, so apps no longer crash at start with "Cannot find module '@aws-sdk/client-cloudwatch-logs'" when they don't list it themselves.
