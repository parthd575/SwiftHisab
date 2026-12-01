import { onRequest as __v1___path___ts_onRequest } from "/Users/parthdave/Downloads/POS/src/frontend/functions/v1/[[path]].ts"

export const routes = [
    {
      routePath: "/v1/:path*",
      mountPath: "/v1",
      method: "",
      middlewares: [],
      modules: [__v1___path___ts_onRequest],
    },
  ]