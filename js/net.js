// Tiny transport layer: a room is a broadcast channel everyone in it shares.
//  - Online: Supabase Realtime "broadcast" (no database tables needed).
//  - Local (?local in the URL): BroadcastChannel between tabs of one browser, for testing.

import { SUPABASE_URL, SUPABASE_KEY } from '../config.js';

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.118.0/+esm';
let clientPromise;

export const isLocal = new URLSearchParams(location.search).has('local');

export async function connect(code, onMessage) {
  const topic = 'space-party-' + code.toUpperCase();
  if (isLocal || !SUPABASE_URL) {
    const bc = new BroadcastChannel(topic);
    bc.onmessage = e => onMessage(e.data.type, e.data.payload);
    return {
      send: (type, payload) => bc.postMessage({ type, payload }),
      close: () => bc.close(),
    };
  }
  clientPromise ||= import(SUPABASE_JS).then(m => m.createClient(SUPABASE_URL, SUPABASE_KEY, {
    realtime: { params: { eventsPerSecond: 40 } },
  }));
  const client = await clientPromise;
  const ch = client.channel(topic, { config: { broadcast: { self: false, ack: false } } });
  ch.on('broadcast', { event: 'm' }, ({ payload }) => onMessage(payload.type, payload.payload));
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('Could not reach the party server')), 12000);
    ch.subscribe(status => {
      if (status === 'SUBSCRIBED') { clearTimeout(t); resolve(); }
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(t); reject(new Error('Connection failed: ' + status)); }
    });
  });
  return {
    send: (type, payload) => ch.send({ type: 'broadcast', event: 'm', payload: { type, payload } }),
    close: () => client.removeChannel(ch),
  };
}
