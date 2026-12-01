import { CaproverRequestError } from "@/Errors/CaproverRequestError.ts";
import type { CaproverConfig } from "@/Protocols/CaproverClientProtocol.ts";
import type { NetDataReply } from "@/Protocols/NetDataMetricProtocol.ts";
import { RedactUtil } from "@/Utils/RedactUtil.ts";

const LOGIN_PATH = "/api/v2/login";
const COOKIE_NAME = "captainCookieAuth";
const COOKIE_PREFIX = `${COOKIE_NAME}=`;
const REQUEST_TIMEOUT_MS = 20_000;
const MAX_ERROR_TEXT_LENGTH = 300;
const HTTP_NOT_FOUND = 404;
const HTTP_SERVER_ERROR = 500;
const HTTP_OK_FIRST = 200;
const HTTP_OK_LAST = 299;
const STATUS_AUTH_TOKEN_INVALID = 1106;
const NET_DATA_OFF_TEXT = "NetData is not running";

export class CaproverNetDataAdapter {
  private cookiePromise: Promise<string> | undefined;

  constructor(private readonly config: CaproverConfig) {}

  async readJson(path: string): Promise<unknown> {
    const firstCookiePromise = this.getCookiePromise();
    const firstReply = await this.fetchPath(path, await firstCookiePromise);
    if (!CaproverNetDataAdapter.isCookieRejected(firstReply)) {
      return this.parseReply(firstReply, await firstCookiePromise);
    }
    // Why: the cookie lasts 480 hours and CapRover restarts forget it, so one fresh login is part of a normal read.
    if (this.cookiePromise === firstCookiePromise) {
      this.cookiePromise = undefined;
    }
    const secondCookie = await this.getCookiePromise();
    const secondReply = await this.fetchPath(path, secondCookie);
    if (CaproverNetDataAdapter.isCookieRejected(secondReply)) {
      throw new CaproverRequestError(
        "CapRover rejected the session cookie for NetData twice. Tell the person to check CAPROVER_PASSWORD and that two-factor login is off.",
      );
    }
    return this.parseReply(secondReply, secondCookie);
  }

  private getCookiePromise(): Promise<string> {
    this.cookiePromise ??= this.login();
    const pending = this.cookiePromise;
    pending.catch(() => {
      if (this.cookiePromise === pending) {
        this.cookiePromise = undefined;
      }
    });
    return pending;
  }

  private async login(): Promise<string> {
    const response = await fetch(new URL(LOGIN_PATH, this.config.url), {
      method: "POST",
      headers: { "content-type": "application/json", "x-namespace": "captain" },
      body: JSON.stringify({ password: this.config.password }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    const cookieLine = response.headers.getSetCookie().find((line) => line.startsWith(COOKIE_PREFIX));
    const cookie = cookieLine?.split(";")[0]?.slice(COOKIE_PREFIX.length);
    if (cookie === undefined || cookie === "") {
      throw new CaproverRequestError("CapRover did not give a session cookie for NetData. Its login answer had no `captainCookieAuth`.");
    }
    return cookie;
  }

  private async fetchPath(path: string, cookie: string): Promise<NetDataReply> {
    const response = await fetch(new URL(path, this.config.url), {
      headers: { cookie: `${COOKIE_PREFIX}${cookie}` },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    return { httpStatus: response.status, text: await response.text() };
  }

  private static isCookieRejected(reply: NetDataReply): boolean {
    try {
      const body: unknown = JSON.parse(reply.text);
      return typeof body === "object" && body !== null && "status" in body && body.status === STATUS_AUTH_TOKEN_INVALID;
    } catch {
      return false;
    }
  }

  private parseReply(reply: NetDataReply, cookie: string): unknown {
    const { httpStatus, text } = reply;
    if (httpStatus === HTTP_SERVER_ERROR && text.includes(NET_DATA_OFF_TEXT)) {
      throw new CaproverRequestError(
        "NetData is off on this CapRover. Turn it on with `set_net_data`, wait about a minute for the container to start, then try again.",
        httpStatus,
      );
    }
    if (httpStatus === HTTP_NOT_FOUND) {
      throw new CaproverRequestError("This NetData has no such chart.", httpStatus);
    }
    if (httpStatus < HTTP_OK_FIRST || httpStatus > HTTP_OK_LAST) {
      const detail = RedactUtil.redactText(text.slice(0, MAX_ERROR_TEXT_LENGTH), [this.config.password, cookie]);
      throw new CaproverRequestError(`NetData answered HTTP ${httpStatus}: ${detail}`, httpStatus);
    }
    try {
      return JSON.parse(text);
    } catch {
      throw new CaproverRequestError("NetData answered with text that is not JSON.", httpStatus);
    }
  }
}
