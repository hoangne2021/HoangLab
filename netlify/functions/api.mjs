import {getStore} from "@netlify/blobs";
import {handle} from "../lib/api.mjs";

export const config = {
  path: "/api/*",
  rateLimit: {windowLimit: 120, windowSize: 60, aggregateBy: ["ip"]}
};
export default async request => handle(request, getStore({name:"hoanglab-v1", consistency:"strong"}));
