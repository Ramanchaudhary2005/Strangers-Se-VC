// Anonymous public-page presence only. No chat sessions or private beta data.
const WINDOW_MS = 120_000;
const KEY = 'strangers:public-presence:v1';
// One atomic command; expiry removes the entire set after traffic stops.
const SCRIPT = `
local cutoff = tonumber(ARGV[1]) - tonumber(ARGV[2])
redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', cutoff)
redis.call('ZADD', KEYS[1], ARGV[1], ARGV[3])
redis.call('PEXPIRE', KEYS[1], tonumber(ARGV[2])+1000)
return redis.call('ZCARD', KEYS[1])
`;
const UUID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Method not allowed' });
  }
  if (req.headers.origin !== 'https://' + req.headers.host ||
      (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin') ||
      !/^application\/json(?:;|$)/i.test(req.headers['content-type'] || '')) {
    return res.status(403).json({ error: 'Same-origin JSON request required' });
  }
  let data;
  try { data = typeof req.body === 'string' ? JSON.parse(req.body) : req.body; }
  catch { return res.status(400).json({ error: 'Invalid data' }); }
  if (!data || typeof data !== 'object' || Object.keys(data).length !== 1 ||
      typeof data.id !== 'string' || !UUID.test(data.id)) {
    return res.status(400).json({ error: 'Invalid session identifier' });
  }
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (!url || !token) return res.status(503).json({ error: 'Presence unavailable' });
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify(['EVAL', SCRIPT, 1, KEY, Date.now(), WINDOW_MS, data.id.toLowerCase()]),
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw new Error('Redis unavailable');
    const { result, error } = await response.json();
    if (error || !Number.isSafeInteger(result) || result < 1) throw new Error('Invalid count');
    return res.status(200).json({ count: result, windowSeconds: WINDOW_MS / 1000 });
  } catch {
    return res.status(503).json({ error: 'Presence unavailable' });
  }
};

export async function POST(req){const headers=Object.fromEntries(req.headers);const data=await req.text();let status=200,payload=null;const out=new Headers();const res={setHeader:(k,v)=>out.set(k,v),status:(v)=>{status=v;return res},json:(v)=>{payload=v;return v}};await handler({method:req.method,headers,body:data},res);return Response.json(payload,{status,headers:out});}
