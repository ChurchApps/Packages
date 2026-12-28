import { inspect } from "util";

/** Writes one JSON object per line to stdout, which Lambda and containers already collect. */
export class LoggingHelper {
  private static _current: LoggingHelper | null = null;
  public static getCurrent = () => {
    if (!LoggingHelper._current) LoggingHelper._current = new LoggingHelper();
    return LoggingHelper._current;
  };

  public error(msg: string | object) {
    throw msg instanceof Error ? msg : new Error(typeof msg === "string" ? msg : JSON.stringify(msg));
  }

  public info(msg: string | object) {
    this.write("info", msg);
  }

  public log(streamName: string, level: string, msg: string | object) {
    this.write(level === "info" ? "info" : "error", msg, streamName);
  }

  /** Nothing is buffered; kept for callers that await it. */
  public flush(): Promise<unknown> {
    return Promise.resolve(null);
  }

  // JSON escapes line breaks, so text sent by a client cannot forge extra log lines.
  private write(level: string, msg: string | object, stream?: string) {
    const message = msg instanceof Error ? msg.stack || msg.message : msg;
    let line: string;
    try {
      line = JSON.stringify({ level, stream, message });
    } catch {
      line = JSON.stringify({ level, stream, message: inspect(message) });
    }
    console.log(line);
  }
}
