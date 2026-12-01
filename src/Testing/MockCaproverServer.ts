import type { MockRequest } from "@/Protocols/MockCaproverProtocol.ts";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const APP_DEFINITIONS_PATH = "/api/v2/user/apps/appDefinitions";
const LOGIN_PATH = "/api/v2/login";
const NET_DATA_PREFIX = "/net-data-monitor/";
const COOKIE_PREFIX = "captainCookieAuth=";

export class MockCaproverServer {
  static readonly TOKEN = "fake-session-token";

  static readonly COOKIE = "fake-cookie-token";

  readonly requests: MockRequest[] = [];

  private server: Server | undefined;

  private rejectedNetDataRequests = 0;

  constructor(
    private readonly routeToReply: Map<string, string>,
    private readonly options: {
      hangGetAppDefinitionsUntil?: () => Promise<void>;
      routeToStatus?: Map<string, number>;
      rejectNetDataRequests?: number;
    } = {},
  ) {}

  async start(): Promise<string> {
    const server = createServer((request, response) => {
      void this.handle(request, response);
    });
    this.server = server;
    await new Promise<void>((resolve) => {
      server.listen(0, "127.0.0.1", () => {
        resolve();
      });
    });
    const { port } = server.address() as AddressInfo;
    return `http://127.0.0.1:${port}`;
  }

  async stop(): Promise<void> {
    const server = this.server;
    if (server === undefined) {
      return;
    }
    await new Promise<void>((resolve) => {
      server.close(() => {
        resolve();
      });
    });
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const body = await MockCaproverServer.readBody(request);
    const method = request.method ?? "GET";
    const [path = "/", query = ""] = (request.url ?? "/").split("?");
    const tokenHeader = request.headers["x-captain-auth"];
    const token = typeof tokenHeader === "string" ? tokenHeader : undefined;
    const cookie = MockCaproverServer.readCookie(request.headers.cookie);
    this.requests.push({ method, path, query, token, cookie, body });
    const pathToOptionalHang = new Map<string, (() => Promise<void>) | undefined>([
      [APP_DEFINITIONS_PATH, this.options.hangGetAppDefinitionsUntil],
    ]);
    const hang = pathToOptionalHang.get(path);
    if (hang !== undefined) {
      await hang();
    }
    const openWithoutTokenPaths = new Set<string>([LOGIN_PATH]);
    const isNetDataPath = path.startsWith(NET_DATA_PREFIX);
    const rejectLimit = this.options.rejectNetDataRequests ?? 0;
    const isRejectedOnPurpose = isNetDataPath && this.rejectedNetDataRequests < rejectLimit;
    if (isRejectedOnPurpose) {
      this.rejectedNetDataRequests += 1;
    }
    const isCookieValid = cookie === MockCaproverServer.COOKIE && !isRejectedOnPurpose;
    const isAuthorized = isNetDataPath ? isCookieValid : token === MockCaproverServer.TOKEN;
    const chart = new URLSearchParams(query).get("chart");
    const routeLookupKey = openWithoutTokenPaths.has(path) || isAuthorized ? `${method} ${path}` : "TOKEN_INVALID";
    const chartLookupKeys = chart === null ? [] : [`${routeLookupKey}#${chart}`];
    const lookupKeys = [...chartLookupKeys, `${routeLookupKey}?${query}`, routeLookupKey];
    const replyKey = lookupKeys.find((key) => this.routeToReply.has(key));
    const reply = replyKey === undefined ? undefined : this.routeToReply.get(replyKey);
    const statusKey = lookupKeys.find((key) => this.options.routeToStatus?.has(key) ?? false);
    const overriddenStatus = statusKey === undefined ? undefined : this.options.routeToStatus?.get(statusKey);
    // Why: a real CapRover answers an unknown path with a plain HTTP 404 ("HTTP 404: Not Found" in the SDK).
    response.statusCode = overriddenStatus ?? (reply === undefined ? HTTP_NOT_FOUND : HTTP_OK);
    response.setHeader("content-type", "application/json");
    if (path === LOGIN_PATH) {
      response.setHeader("set-cookie", `${COOKIE_PREFIX}${MockCaproverServer.COOKIE}; Path=/; HttpOnly`);
    }
    response.end(reply ?? "Not Found");
  }

  private static readCookie(header: string | undefined): string | undefined {
    const pair = header?.split(";").map((part) => part.trim()).find((part) => part.startsWith(COOKIE_PREFIX));
    return pair?.slice(COOKIE_PREFIX.length);
  }

  private static async readBody(request: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      chunks.push(Buffer.from(chunk as Uint8Array));
    }
    const text = Buffer.concat(chunks).toString("utf8");
    const isForm = (request.headers["content-type"] ?? "").startsWith("multipart/form-data");
    if (text === "") {
      return undefined;
    }
    return isForm ? text : JSON.parse(text);
  }
}
