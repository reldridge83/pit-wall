import {createRemoteHandler,redisStore} from '../server/remote-service.mjs';
const key=process.env.PITWALL_REMOTE_KEY||'';
const url=process.env.UPSTASH_REDIS_REST_URL||'',token=process.env.UPSTASH_REDIS_REST_TOKEN||'';
const handler=createRemoteHandler({key,store:key&&/^https:\/\//.test(url)&&token?redisStore(url,token,key):null});
export const GET=handler;
export const POST=handler;
