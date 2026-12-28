---
"@churchapps/apihelper": major
---

Install far fewer packages. No export was removed.

- `mysql2` is now an optional peer dependency. Apps that call `Pool`, `DB` or `DBCreator` must add `mysql2` to their own dependencies.
- `LoggingHelper` writes one JSON line per message to stdout instead of using winston. In staging and prod it no longer writes to its own `<appName>_<appEnv>` CloudWatch log group; on Lambda the lines are in the function's log group.
- `.env` is read with Node's built-in loader instead of dotenv.
