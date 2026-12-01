export type MockRequest = {
  method: string;
  path: string;
  query: string;
  token: string | undefined;
  cookie: string | undefined;
  body: unknown;
};
