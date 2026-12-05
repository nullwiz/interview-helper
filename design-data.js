// System design content and the grind plan. Rendered by grind.html; checked by verify.mjs.
// Problem set and the delivery framework follow the order Hello Interview teaches; the write-ups,
// numbers and diagrams are my own summaries of the standard designs, not their text.

const SD_GUIDE = `Say each step out loud as you move on, so the interviewer can follow and steer.

1. Requirements (~5 min)
Functional: the top 3 "users should be able to …". Park the rest as out of scope, out loud.
Non-functional: 3-5 qualities, quantified and specific to this system. "Low latency" is weak; "redirect in under 100 ms at p99" is strong.
Always state where you sit on consistency vs availability (CAP) and why. Booking, payments, inventory: consistency. Feeds, likes, views, search: availability.
Scale: daily users, read/write ratio, data size. Only do maths when it changes a decision.

2. Core entities (~2 min)
The nouns your API returns and your DB stores. A list is enough; fields come later.

3. API (~5 min)
REST by default, one endpoint per functional requirement. The user comes from the auth token, never the request body. Use WebSockets/SSE only when the requirement is real-time.

4. Data flow (only for pipelines: crawlers, aggregators, ETL)
A numbered list of what happens to the data, start to end.

5. High-level design (~10-15 min)
Walk the functional requirements one at a time and draw just enough to satisfy each. Keep it simple; note the scaling problems you see and defer them. Name the DB tables/keys as you draw.

6. Deep dives (~10 min)
Go back to each non-functional requirement and show how the design meets it: scaling, consistency, fault tolerance, bottlenecks. Lead these yourself at senior level; expect the interviewer to steer some.

Habits that score
- Narrate trade-offs: "I'd pick X over Y because Z; Y wins if W."
- Say what you'd monitor and what breaks first.
- Pick concrete technologies and know one property of each you're relying on.
- Don't front-load scale tricks (sharding, caching) into the high-level design before a requirement needs them.

Numbers to know (order of magnitude, 2025 hardware)
- Memory read ~100 ns; SSD random read ~100 µs; same-datacenter round trip ~0.5 ms; cross-continent ~100-150 ms.
- One server: 100s of GB to a few TB of RAM, tens of TB of SSD, 10-25 Gbps network.
- Redis: ~100k+ ops/s per node, sub-millisecond. Fine as the primary store for a few hundred GB.
- Postgres/MySQL: ~10-50k simple queries/s per node with good indexes; single node fine up to several TB.
- DynamoDB/Cassandra: effectively unlimited with good partition keys; ~1000 writes/s per partition (Dynamo).
- Kafka: ~1M small messages/s per broker; retention measured in days.
- App server: ~10k-100k concurrent connections (WebSockets) per box.
- 1 day ≈ 100k seconds. 1M requests/day ≈ 12/s. 1B/day ≈ 12k/s.

Seven patterns that cover most problems
1. Real-time updates: polling → long polling → SSE (server to client) → WebSockets (both ways). Behind them, pub/sub (Redis, Kafka) routes events to whichever server holds the user's connection.
2. Dealing with contention (tickets, auctions, inventory): DB transaction with row lock or a conditional update (WHERE status='available'); optimistic concurrency with a version column; a distributed lock with TTL (Redis) for holds that span user think-time; queue the requests for extreme hot spots.
3. Multi-step processes (orders, ride lifecycle, payments): a durable workflow engine (Temporal, Step Functions) or an event-sourced saga, so a crash mid-way resumes instead of losing state.
4. Scaling reads: indexes → read replicas → cache (Redis, CDN) → denormalise/precompute. Mind invalidation and hot keys.
5. Scaling writes: shard/partition by a key that spreads load; batch writes; queue to absorb bursts; split hot keys (key:0..N) and sum on read.
6. Handling large blobs: never through your servers. Presigned URLs straight to S3, multipart + resumable for big files, CDN for downloads, S3 events to update metadata.
7. Managing long-running tasks: return a job id immediately, put the work on a queue, workers process it, client polls or gets notified.`;

// nodes: [id, label, kind, col, row, step, note]   edges: [from, to, label, step, both?]
// kinds: client edge service data cache queue blob worker external
const DESIGNS = [
  {
    id: 'bitly', title: 'URL shortener (Bitly)', tag: 'Unique IDs, read-heavy, caching',
    reqs: `Functional
- Create a short URL from a long one, optionally with a custom alias and an expiry.
- Visiting the short URL redirects to the original.
Out of scope: analytics, accounts, editing links.

Non-functional
- Short codes are unique (no two long URLs share a code).
- Redirect in under 100 ms.
- 100M daily users, ~1B URLs stored. Reads outnumber writes ~1000:1.
- Availability over consistency for redirects; a new link working a second later is fine.`,
    entities: `Url: short_code (PK), long_url, created_at, expires_at, owner_id
User`,
    api: `POST /urls            { long_url, custom_alias?, expires_at? }  -> { short_url }
GET  /{short_code}    -> 302 Found, Location: long_url`,
    nodes: [
      ['client', 'Client', 'client', 0, 1, 1],
      ['gw', 'API gateway / LB', 'edge', 1, 1, 1, `Routes POST to the write service and GET /{code} to the redirect service, so each scales on its own. Reads are ~1000x writes.`],
      ['write', 'Write service', 'service', 2, 0, 1, `Validates the URL, gets a unique code, inserts the row. Custom alias: insert it and let the unique constraint reject duplicates.`],
      ['read', 'Redirect service', 'service', 2, 2, 1, `Looks up the code and returns 302. 302, not 301: browsers cache 301 forever, which breaks expiry, edits and click counting.`],
      ['counter', 'Counter (Redis INCR)', 'cache', 1, 0, 2, `A global counter, base62-encoded: 7 chars = 62^7 ≈ 3.5 trillion codes. Each write server grabs a batch of 1000 ids at once, so Redis isn't hit per request. Codes are guessable; if that matters, scramble the number with a bijection first.`],
      ['db', 'URL DB (code → url)', 'data', 3, 1, 1, `1B rows × ~500 B ≈ 500 GB: one Postgres primary plus read replicas is enough. short_code is the primary key, so lookups are a single index hit.`],
      ['cache', 'Redis cache', 'cache', 1, 2, 3, `Cache-aside, LRU. Link traffic follows a power law, so a small cache serves most reads. Long TTL: mappings never change.`],
    ],
    edges: [
      ['client', 'gw', 'POST /urls · GET /{code}', 1], ['gw', 'write', '', 1], ['gw', 'read', '', 1],
      ['write', 'db', 'insert', 1], ['read', 'db', 'lookup', 1],
      ['write', 'counter', 'next id batch', 2], ['read', 'cache', 'get code', 3],
    ],
    steps: [
      `Satisfy the two functional requirements: a write path that stores code → URL, a read path that returns 302.`,
      `Uniqueness: a counter plus base62 gives short codes with no collision checks.`,
      `Scale reads: cache hot codes, scale the redirect service horizontally, add read replicas.`,
    ],
    deep: [
      [`How do you generate short codes?`, `Options, worst to best:
- Hash the long URL (MD5/SHA) and take 7 chars: collisions need a check-and-retry; the same URL always gets the same code (could be a feature).
- Random 7 base62 chars + insert-if-absent: simple; collisions are rare until the space fills up.
- Counter + base62: no collisions, shortest codes. Redis INCR is atomic; fetch ranges of 1000 per server so the counter isn't a bottleneck or a single point of failure (lost ranges just leave gaps).`],
      [`How do you hit 100 ms at peak?`, `100M DAU × ~10 clicks ≈ 1B/day ≈ 12k rps average, maybe 100k at peak. The redirect service is stateless, so add instances. Redis absorbs hot keys. Read replicas take the misses. A CDN or edge workers can serve redirects for the hottest codes.`],
      [`Expiring links?`, `Check expires_at on read (cheap, always correct), and a background job deletes expired rows to reclaim space.`],
      [`What if the counter's Redis goes down?`, `Run it with a replica and persistence. Because servers hold ranges, they keep working until they've used up their current batch. After a failover, skip ahead by a safe margin so no id is handed out twice.`],
    ],
  },
  {
    id: 'rate-limiter-design', title: 'Distributed rate limiter', tag: 'Token bucket, Redis, atomicity',
    reqs: `Functional
- Limit requests per client (user id, API key or IP) according to configurable rules, e.g. 100 req/min per user on /search.
- Rejected requests get HTTP 429 with headers saying when to retry.

Non-functional
- Adds under ~5 ms to each request.
- Works across many gateway instances (the limit is global, not per box).
- Highly available: if the limiter breaks, the API must not go down (fail open).
- 1M requests/s across 100M clients.`,
    entities: `Rule: client tier, endpoint, limit, window
Client identity: user id / API key / IP
Bucket state: tokens, last_refill (per client per rule)`,
    api: `isAllowed(client_id, rule_id) -> { allowed, remaining, reset_at }
HTTP 429 Too Many Requests
  X-RateLimit-Limit, X-RateLimit-Remaining, Retry-After`,
    nodes: [
      ['client', 'Clients', 'client', 0, 1, 1],
      ['gw', 'API gateway + limiter', 'edge', 1, 1, 1, `Limit at the gateway so every service is covered and rejected traffic never reaches them. A limiter inside each service duplicates logic; a separate limiter service adds a network hop.`],
      ['svc', 'Backend services', 'service', 3, 1, 1],
      ['redis', 'Redis (token buckets)', 'cache', 2, 0, 2, `One hash per client+rule: {tokens, last_refill}. A Lua script refills from elapsed time and takes a token atomically, so two gateways can't both spend the last token.`],
      ['rules', 'Rules config', 'data', 2, 2, 2, `Rules rarely change: gateways load them at boot, cache them in memory, and watch for updates (or poll every 30 s).`],
      ['shards', 'Redis cluster (shard by client)', 'cache', 3, 0, 3, `100M clients × ~100 B = ~10 GB, but 1M ops/s needs ~10+ nodes. Shard by client key with Redis Cluster; each client's bucket lives on one node, so the Lua script stays single-key.`],
    ],
    edges: [
      ['client', 'gw', 'request', 1], ['gw', 'svc', 'if allowed', 1], ['gw', 'redis', 'Lua: refill + take', 2],
      ['rules', 'gw', 'rules', 2], ['redis', 'shards', 'scale out', 3],
    ],
    steps: [
      `Put the limiter in the gateway, in front of every service.`,
      `Make it global: shared bucket state in Redis, updated atomically with a Lua script; rules cached in memory.`,
      `Scale and survive: shard Redis by client, fail open on errors, local pre-checks for very hot clients.`,
    ],
    deep: [
      [`Which algorithm?`, `- Fixed window counter: INCR key per minute. Cheap; allows 2× bursts at window edges.
- Sliding log: store every timestamp. Exact; memory heavy.
- Sliding window counter: weight the previous window's count. Cheap and close to exact.
- Token bucket: capacity + refill rate. Allows controlled bursts; two numbers per client. The usual answer.
- Leaky bucket: smooths output to a fixed rate; good for protecting a downstream, not for API quotas.`],
      [`Race conditions between gateways?`, `Read-then-write from two gateways can both see 1 token left. Fix: do the whole refill-and-take in a single Lua script (atomic in Redis), or INCR-then-check for fixed windows.`],
      [`Redis is slow or down?`, `Fail open with a short timeout (a few ms) and alert; an outage of the limiter shouldn't become an outage of the API. For abuse-critical endpoints (login), fail closed instead and say why.`],
      [`Reducing latency further?`, `Keep Redis in the same region/AZ, use connection pooling and pipelining. For huge clients, give each gateway a local slice of the budget and sync periodically: slightly inaccurate, no network hop.`],
    ],
  },
  {
    id: 'dropbox', title: 'File storage and sync (Dropbox)', tag: 'Large blobs, presigned URLs, sync',
    reqs: `Functional
- Upload a file, download a file.
- Share a file with other users.
- Files sync automatically across a user's devices.

Non-functional
- Availability over consistency (seeing a file a few seconds late is fine).
- Files up to 50 GB; uploads resumable.
- Low-latency sync; secure and durable storage.`,
    entities: `File: the bytes, in blob storage
FileMetadata: id, name, size, owner_id, s3_key, status (uploading/ready), chunk list, updated_at
Share: file_id, user_id
User`,
    api: `POST /files                  { name, size, chunk fingerprints } -> { file_id, presigned upload URLs }
PATCH /files/{id}/chunks      { chunk id, status: uploaded }
GET  /files/{id}              -> { metadata, presigned download URL }
POST /files/{id}/share        { user_ids }
GET  /changes?cursor=...      -> files changed since cursor`,
    nodes: [
      ['client', 'Client (sync agent)', 'client', 0, 1, 1, `Watches the local folder, splits files into ~5-10 MB chunks, fingerprints each chunk (SHA-256). Only changed chunks get uploaded.`],
      ['gw', 'API gateway', 'edge', 1, 1, 1],
      ['files', 'File service', 'service', 2, 1, 1, `Metadata only. Creates the record, hands out presigned URLs, tracks chunk status, answers /changes.`],
      ['meta', 'Metadata DB', 'data', 3, 1, 1, `Postgres or DynamoDB. FileMetadata by id; Shares indexed by user_id so "files shared with me" is one query.`],
      ['s3', 'S3 (chunks)', 'blob', 2, 3, 2, `Durable, cheap, scales without you. Multipart upload; the client uploads chunks in parallel and resumes the missing ones after a failure.`],
      ['cdn', 'CDN', 'edge', 0, 3, 3, `Downloads served from the edge with signed, expiring URLs.`],
      ['sync', 'Change feed', 'queue', 3, 0, 3, `Every metadata change appends to a per-user change log. Clients poll /changes with their cursor (or hold a WebSocket/long-poll open for near-instant sync).`],
    ],
    edges: [
      ['client', 'gw', 'metadata calls', 1], ['gw', 'files', '', 1], ['files', 'meta', 'read/write', 1],
      ['client', 's3', 'presigned PUT chunks', 2], ['s3', 'files', 'upload event', 2],
      ['s3', 'cdn', '', 3], ['cdn', 'client', 'download', 3], ['files', 'sync', 'append change', 3],
    ],
    steps: [
      `Metadata goes through your service; the file bytes don't (yet).`,
      `Bytes go straight from the client to S3 with presigned multipart URLs; S3 notifies the service when chunks land.`,
      `Downloads via CDN; sync via a change log that clients follow with a cursor.`,
    ],
    deep: [
      [`Why not upload through your servers?`, `50 GB through an app server ties up bandwidth and memory, and a dropped connection restarts the whole thing. Presigned URLs push the bytes directly to S3, which scales without you; your service only signs and tracks.`],
      [`Resumable and fast uploads?`, `Chunk the file (~5-10 MB), fingerprint each chunk, upload chunks in parallel via multipart upload. On resume, ask which chunks are done and send the rest. Dedupe: if a fingerprint already exists, skip uploading it.`],
      [`Sync conflicts?`, `Last writer wins on the server, and the loser's version is saved as a "conflicted copy" so nothing is lost. Ordering via per-file version numbers.`],
      [`Security?`, `Presigned URLs expire in minutes and are scoped to one object. Encrypt at rest (S3 SSE) and in transit. Check the Share table before signing a download URL.`],
    ],
  },
  {
    id: 'ticketmaster', title: 'Ticket booking (Ticketmaster)', tag: 'Contention, consistency, surges',
    reqs: `Functional
- View an event (seat map, prices).
- Search events by name, date, location.
- Book tickets.

Non-functional
- Strong consistency for booking: never sell a seat twice.
- High availability for viewing and search.
- Surges: 10M users hitting one popular event at on-sale time.
- Read-heavy: ~100:1 views to bookings.`,
    entities: `Event, Venue, Performer
Ticket: id, event_id, seat, price, status (available / reserved / booked), reserved_until
Booking: id, user_id, ticket_ids, status, payment_id`,
    api: `GET  /events/{id}                  -> event, venue, available tickets
GET  /events/search?q=&date=&loc=  -> events
POST /bookings/reserve             { ticket_ids } -> { booking_id, expires_at }
POST /bookings/confirm             { booking_id, payment details }`,
    nodes: [
      ['client', 'Client', 'client', 0, 2, 1],
      ['gw', 'API gateway', 'edge', 1, 2, 1],
      ['event', 'Event service', 'service', 2, 1, 1],
      ['search', 'Search service', 'service', 2, 2, 1],
      ['booking', 'Booking service', 'service', 2, 3, 1, `Reserve, then confirm after payment. The key line is the conditional update: UPDATE tickets SET status='reserved' WHERE id IN (...) AND status='available'. 0 rows updated = someone beat you.`],
      ['db', 'Postgres', 'data', 4, 2, 1, `Events, tickets, bookings. Relational + ACID transactions: exactly what double-booking prevention needs.`],
      ['lock', 'Redis seat holds (TTL 10 min)', 'cache', 3, 4, 2, `SET ticket:{id} {user} NX EX 600 when a user picks seats. The hold expires on its own if they abandon checkout, with no cleanup cron.`],
      ['pay', 'Payment provider', 'external', 1, 4, 2, `Stripe. Confirm the booking on its webhook, in a transaction that flips tickets to booked.`],
      ['es', 'Elasticsearch', 'data', 3, 1, 3, `Full-text and geo search. Kept in sync from Postgres via change data capture.`],
      ['cache', 'Event cache / CDN', 'cache', 2, 0, 3, `Event details barely change: cache them hard.`],
      ['queue', 'Virtual waiting room', 'queue', 1, 3, 3, `For hot events: users join a queue (Redis sorted set), get admitted N per second, and are notified over SSE/WebSocket. Protects the booking path and is fairer.`],
    ],
    edges: [
      ['client', 'gw', '', 1], ['gw', 'event', '', 1], ['gw', 'search', '', 1], ['gw', 'booking', '', 1],
      ['event', 'db', '', 1], ['search', 'db', 'slow LIKE query', 1], ['booking', 'db', 'transaction', 1],
      ['booking', 'lock', 'hold seats', 2], ['booking', 'pay', 'charge / webhook', 2, true],
      ['search', 'es', 'query', 3], ['db', 'es', 'CDC', 3], ['event', 'cache', '', 3], ['gw', 'queue', 'hot events', 3], ['queue', 'booking', 'admit N/s', 3],
    ],
    steps: [
      `Three services for the three requirements, one relational DB. Booking uses a transaction.`,
      `Two-phase booking: hold seats with a TTL while the user pays, confirm on the payment webhook.`,
      `Scale reads (cache, Elasticsearch) and absorb surges with a virtual waiting room.`,
    ],
    deep: [
      [`How do you hold seats during checkout?`, `- Status column + reserved_until, with a cron to release expired holds: works, but the cron lags and adds load.
- Same, but treat reserved rows past reserved_until as available in queries: no cron needed.
- Distributed lock in Redis with TTL: expiry is automatic and the DB stays clean; if Redis loses the lock, the DB's conditional update is still the final guard.`],
      [`How do you guarantee no double booking?`, `The database is the source of truth: a conditional UPDATE (… AND status='available') or SELECT … FOR UPDATE in a transaction, or optimistic concurrency with a version column. Redis holds are a UX layer on top, never the only guard.`],
      [`10M users at on-sale?`, `Waiting room in front of booking; cache event pages at the CDN; seat-map availability pushed over SSE rather than polled; scale booking horizontally (the DB row locks are per ticket, so contention is spread out).`],
      [`Search at scale?`, `Elasticsearch with CDC from Postgres; cache popular queries; CDN for the results of the most common ones.`],
    ],
  },
  {
    id: 'uber', title: 'Ride sharing (Uber)', tag: 'Geospatial index, matching, locks',
    reqs: `Functional
- Rider gets a fare estimate for pickup → destination.
- Rider requests a ride and is matched with a nearby available driver.
- Driver accepts/declines and navigates to pickup and drop-off.

Non-functional
- Matching in under 1 minute, or fail.
- Strong consistency in matching: a driver is never assigned two rides at once.
- High write throughput for driver locations (~10M drivers every ~5 s ≈ 2M updates/s at peak).
- Handle peaks by region (concerts, rush hour).`,
    entities: `Rider, Driver
Fare: pickup, destination, price, eta
Ride: rider_id, driver_id, fare_id, status
Location: driver_id, lat, lng, updated_at`,
    api: `POST  /fare                { pickup, destination } -> Fare
POST  /rides               { fare_id } -> Ride
POST  /drivers/location    { lat, lng }        (every ~5 s)
PATCH /rides/{id}          { accept | decline | pickedUp | dropOff }`,
    nodes: [
      ['rider', 'Rider app', 'client', 0, 1, 1],
      ['driver', 'Driver app', 'client', 0, 3, 1],
      ['gw', 'API gateway', 'edge', 1, 2, 1],
      ['maps', 'Maps API (ETA, route)', 'external', 2, 0, 1],
      ['ride', 'Ride service', 'service', 2, 1, 1, `Fare estimates (via the maps provider) and ride lifecycle. Owns the Ride table.`],
      ['db', 'Ride DB', 'data', 3, 0, 1],
      ['match', 'Matching service', 'service', 3, 1, 1, `Finds nearby available drivers, offers the ride to the best one, waits ~10 s, moves to the next on decline/timeout.`],
      ['loc', 'Location service', 'service', 2, 3, 1, `Ingests driver pings. Write-heavy, so it writes only to the in-memory geo index, not a relational DB.`],
      ['geo', 'Redis geo index', 'cache', 3, 3, 2, `GEOADD drivers lng lat id; GEOSEARCH within 2 km. Geohash-based under the hood. Shard by city/region; stale entries expire.`],
      ['lock', 'Redis driver lock (TTL)', 'cache', 4, 1, 3, `SET driver:{id} ride NX EX 10 before offering, so no other request can offer that driver a ride. Expires if the driver doesn't answer.`],
      ['push', 'Push notifications', 'external', 1, 3, 1],
    ],
    edges: [
      ['rider', 'gw', '', 1], ['driver', 'gw', 'location · accept', 1], ['gw', 'ride', '', 1], ['gw', 'loc', '', 1],
      ['ride', 'maps', 'route + ETA', 1], ['ride', 'db', '', 1], ['ride', 'match', '', 1], ['match', 'push', 'offer ride', 1], ['push', 'driver', '', 1],
      ['loc', 'geo', 'GEOADD', 2], ['match', 'geo', 'nearby drivers', 2], ['match', 'lock', 'lock driver', 3],
    ],
    steps: [
      `Core flows: fare estimate, ride request, matching, driver accept.`,
      `Proximity: driver pings go into an in-memory geospatial index that matching queries.`,
      `Consistency: lock a driver with a TTL while the offer is out, so they're never double-booked.`,
    ],
    deep: [
      [`2M location updates/s?`, `Don't put them in Postgres. Redis GEO (sharded by region) handles it in memory. Reduce load with adaptive pings: less often when the driver is stationary or on a trip. Only the latest position matters; history (if needed) goes to a stream like Kafka → cold storage.`],
      [`Geohash vs quadtree vs H3?`, `Geohash: string prefix = area; easy to shard and index; edge cases at cell borders (query neighbour cells too). Quadtree: adapts to density, but needs rebuilding as drivers move. H3 (Uber): hexagons, uniform neighbour distances. For an interview, Redis GEO (geohash) is the pragmatic answer.`],
      [`Never offer one driver two rides?`, `Distributed lock per driver with a short TTL, taken before the offer. If the driver declines or the TTL expires, the lock releases and matching tries the next driver.`],
      [`No dropped ride requests?`, `Put requests on a durable queue (Kafka) partitioned by region, or run matching as a durable workflow (Temporal): if a matcher dies mid-request, another resumes it.`],
    ],
  },
  {
    id: 'whatsapp', title: 'Chat app (WhatsApp)', tag: 'WebSockets, pub/sub, delivery guarantees',
    reqs: `Functional
- 1:1 and group chats (up to ~100 members).
- Send and receive messages in real time.
- Messages sent while you're offline arrive when you reconnect (up to 30 days).
- Send media attachments.

Non-functional
- Delivery in under 500 ms when both are online.
- Guaranteed delivery: no message lost.
- Billions of users, ~100k+ connections per server.
- Messages aren't kept on the server longer than needed.`,
    entities: `User, Client (a user's device)
Chat, ChatParticipant
Message: id, chat_id, sender_id, content, created_at
Inbox: client_id, message_id   (undelivered messages per device)`,
    api: `WebSocket, client → server:
  sendMessage { chat_id, message, attachments } -> ack { message_id }
  createAttachment -> presigned upload URL
  ackMessage { message_id }
WebSocket, server → client:
  newMessage { chat_id, message }
  chatUpdate { chat_id, participants }`,
    nodes: [
      ['a', 'Alice', 'client', 0, 1, 1],
      ['b', 'Bob', 'client', 0, 3, 1],
      ['lb', 'L4 load balancer', 'edge', 1, 2, 1, `L4 so WebSocket connections stay pinned to one chat server.`],
      ['chat', 'Chat servers (WebSocket)', 'service', 2, 2, 1, `Each server keeps a map user/device → open socket. On send: store message, write one Inbox row per recipient device, push to whoever is connected, ack the sender.`],
      ['parts', 'Chats + participants DB', 'data', 3, 1, 1],
      ['msgs', 'Messages + Inbox (Cassandra)', 'data', 4, 2, 1, `Write-heavy and partitioned by chat_id (messages) or client_id (inbox). Inbox rows are deleted on ack; messages get a 30-day TTL.`],
      ['pubsub', 'Redis pub/sub (by user id)', 'queue', 3, 3, 2, `Each chat server subscribes to the channels of the users connected to it. To deliver, publish to the recipient's channel; whichever server holds them receives it. Fire-and-forget: the Inbox is the guarantee.`],
      ['s3', 'S3 attachments', 'blob', 2, 0, 3],
    ],
    edges: [
      ['a', 'lb', 'WebSocket', 1, true], ['b', 'lb', 'WebSocket', 1, true], ['lb', 'chat', '', 1, true],
      ['chat', 'parts', 'members of chat', 1], ['chat', 'msgs', 'message + inbox rows', 1],
      ['chat', 'pubsub', 'publish / subscribe', 2, true], ['a', 's3', 'presigned upload', 3],
    ],
    steps: [
      `One server: store the message plus an inbox row per recipient, push to connected recipients, delete inbox rows on ack.`,
      `Many servers: route messages to the server holding the recipient's socket with pub/sub keyed by user.`,
      `Attachments go straight to S3; offline devices drain their inbox on reconnect.`,
    ],
    deep: [
      [`How is delivery guaranteed?`, `Persist first, deliver second. The message and per-device Inbox rows are written before the sender gets an ack. The recipient's client acks each message; only then is its Inbox row deleted. On reconnect, the client pulls everything left in its Inbox. Message ids are idempotent, so redelivery is harmless.`],
      [`Routing across thousands of chat servers?`, `Redis pub/sub keyed by user id (simple, fire-and-forget, inbox covers losses). Alternative: consistent hashing of users onto chat servers, with a registry (ZooKeeper) that knows which server owns whom; harder to rebalance.`],
      [`Multiple devices per user?`, `Make Client a first-class entity: Inbox rows are per device, and sending fans out to every device of every participant (cap devices per user, e.g. 3).`],
      [`Ordering?`, `Order by a server-assigned timestamp or per-chat sequence within the chat_id partition. Clients sort by it and can reorder late arrivals.`],
    ],
  },
  {
    id: 'news-feed', title: 'News feed (Facebook)', tag: 'Fan-out on write vs read, celebrities',
    reqs: `Functional
- Create posts.
- Follow other users.
- View a feed of posts from people you follow, newest first, with pagination.

Non-functional
- Eventual consistency is fine: a post can take up to a minute to appear.
- Feed loads in under 500 ms.
- 2B users; no limit on follows or followers (celebrities have 100M+).`,
    entities: `User
Follow: follower_id, followee_id
Post: id, author_id, content, created_at
Feed (precomputed): user_id -> list of post ids`,
    api: `POST /posts                     { content } -> { post_id }
PUT  /users/{id}/followers       (follow)
GET  /feed?page_size=&cursor=    -> { posts, next_cursor }`,
    nodes: [
      ['client', 'Client', 'client', 0, 2, 1],
      ['gw', 'API gateway', 'edge', 1, 2, 1],
      ['post', 'Post service', 'service', 2, 1, 1],
      ['follow', 'Follow service', 'service', 2, 3, 1],
      ['feed', 'Feed service', 'service', 2, 2, 1, `Naive version: get my followees, query each one's recent posts, merge by time. Fine for 100 followees, hopeless for 10k.`],
      ['posts', 'Posts DB', 'data', 3, 1, 1, `DynamoDB: partition key author_id, sort key created_at → "recent posts by X" is one query.`],
      ['follows', 'Follow graph DB', 'data', 4, 3, 1, `DynamoDB: PK follower, SK followee; a global secondary index the other way for "who follows X".`],
      ['queue', 'Fan-out queue', 'queue', 3, 0, 2],
      ['workers', 'Fan-out workers', 'worker', 4, 0, 2, `For each new post, look up the author's followers and prepend the post id to each follower's precomputed feed. Async, so posting stays fast.`],
      ['celeb', 'Celebrity posts cache', 'cache', 1, 3, 3, `Recent posts of the few thousand accounts too big to fan out. Feed service merges them into the precomputed feed at read time.`],
      ['feeds', 'Precomputed feeds (Redis)', 'cache', 5, 2, 2, `A capped list (~500 post ids) per user. Reading a feed = one lookup, then hydrate the posts from cache.`],
    ],
    edges: [
      ['client', 'gw', '', 1], ['gw', 'post', '', 1], ['gw', 'follow', '', 1], ['gw', 'feed', '', 1],
      ['post', 'posts', '', 1], ['follow', 'follows', 'write', 1], ['feed', 'follows', 'followees', 1], ['feed', 'posts', 'recent posts', 1],
      ['post', 'queue', 'new post', 2], ['queue', 'workers', '', 2], ['workers', 'follows', 'followers of author', 2],
      ['workers', 'feeds', 'prepend post id', 2], ['feed', 'feeds', 'read feed', 2],
      ['feed', 'celeb', 'merge at read', 3],
    ],
    steps: [
      `Naive: build the feed on read by querying each followee's posts.`,
      `Fan-out on write: precompute each user's feed asynchronously when someone they follow posts.`,
      `Hybrid for celebrities: don't fan out authors with millions of followers; merge their recent posts in at read time.`,
    ],
    deep: [
      [`Fan-out on write vs on read?`, `Write: reads are one lookup, but a celebrity post means 100M writes. Read: no write amplification, but reads are slow for users who follow many. Hybrid: fan out on write for normal authors; for authors above a follower threshold, skip fan-out and merge their latest posts at read time (few celebrities per user, cached).`],
      [`Pagination?`, `Cursor = the last post's (created_at, id). Stable under new inserts, unlike offset pagination.`],
      [`Hot posts?`, `A viral post is read millions of times: post cache with replicas, or several copies of the key (post:{id}:0..N) to spread load.`],
      [`Inactive users?`, `Don't fan out to users who haven't logged in for weeks; build their feed on read when they come back.`],
    ],
  },
  {
    id: 'youtube', title: 'Video streaming (YouTube)', tag: 'Blob upload, transcoding DAG, adaptive bitrate',
    reqs: `Functional
- Upload videos.
- Watch (stream) videos.
- View video metadata.

Non-functional
- Availability over consistency.
- Uploads up to tens of GB; resumable.
- Low-latency playback that adapts to bandwidth.
- ~1M uploads/day, ~100M views/day.`,
    entities: `User
Video: the raw file and the transcoded segments
VideoMetadata: id, title, owner, status, manifest_url`,
    api: `POST /videos           { title, size } -> { video_id, presigned multipart URLs }
GET  /videos/{id}      -> metadata + manifest URL`,
    nodes: [
      ['client', 'Client', 'client', 0, 1, 1],
      ['gw', 'API gateway', 'edge', 1, 1, 1],
      ['video', 'Video service', 'service', 2, 1, 1],
      ['meta', 'Metadata DB', 'data', 3, 1, 1, `Cassandra or Dynamo keyed by video_id: read-heavy, simple lookups, huge scale.`],
      ['raw', 'S3 raw uploads', 'blob', 2, 2, 1, `Multipart, presigned, resumable: the client tracks which parts finished.`],
      ['pipe', 'Transcoding DAG', 'worker', 3, 2, 2, `Split the video into segments (a few seconds each) → transcode every segment into several resolutions/codecs in parallel → write a manifest. Orchestrated as a DAG (Temporal or similar).`],
      ['out', 'S3 segments + manifests', 'blob', 3, 3, 2],
      ['cdn', 'CDN', 'edge', 1, 3, 3, `Segments are immutable files: perfect CDN content. Popular videos stay at the edge.`],
    ],
    edges: [
      ['client', 'gw', 'metadata', 1], ['gw', 'video', '', 1], ['video', 'meta', '', 1], ['client', 'raw', 'presigned upload', 1],
      ['raw', 'pipe', 'upload done event', 2], ['pipe', 'out', 'segments', 2], ['pipe', 'meta', 'status, manifest URL', 2],
      ['out', 'cdn', '', 3], ['cdn', 'client', 'manifest + segments', 3],
    ],
    steps: [
      `Metadata through the service, bytes straight to S3.`,
      `Transcode in parallel: segments × resolutions, plus a manifest listing them.`,
      `Stream from the CDN; the player picks a bitrate per segment (adaptive bitrate).`,
    ],
    deep: [
      [`How does adaptive bitrate streaming work?`, `HLS/DASH: the manifest lists every resolution and its segment URLs. The player measures bandwidth and fetches each next segment at the best quality it can sustain, switching mid-video without stalling.`],
      [`Making transcoding fast?`, `Split first, then transcode segments in parallel across many workers; it's embarrassingly parallel. A DAG orchestrator retries failed segments and marks the video ready when all pieces exist.`],
      [`Resumable uploads?`, `S3 multipart upload: the client uploads parts, records which finished, and only retries missing ones. Fingerprints per chunk allow dedupe.`],
      [`Reads at 100M views/day?`, `CDN for segments (most of the bytes), cache for hot metadata, and replicated metadata DB. Long tail videos come from S3 through the CDN on miss.`],
    ],
  },
  {
    id: 'web-crawler', title: 'Web crawler', tag: 'Pipelines, queues, politeness',
    reqs: `Functional
- Crawl the web starting from seed URLs.
- Extract and store the text of each page; follow the links found.

Non-functional
- Fault tolerant: a crash loses no progress.
- Polite: obey robots.txt and limit requests per domain.
- Efficient: 10B pages in 5 days ≈ 23k pages/s.`,
    entities: `URL (in the frontier): url, depth, status
Page text (S3)
Domain: robots.txt, crawl delay, last crawl time`,
    api: `Data flow, not an API:
1. Take a URL from the frontier.
2. Resolve DNS, fetch the HTML (respecting robots and rate limits).
3. Store the raw HTML.
4. Parse: extract text, store it; extract links.
5. Dedupe links, push new ones onto the frontier.`,
    nodes: [
      ['seeds', 'Seed URLs', 'client', 0, 1, 1],
      ['frontier', 'URL frontier (SQS/Kafka)', 'queue', 1, 1, 1],
      ['crawler', 'Crawler workers', 'worker', 2, 1, 1, `Network-bound. Fetch, store HTML in S3, enqueue for parsing. Separate from parsing so each stage scales and retries independently.`],
      ['web', 'Web servers', 'external', 3, 0, 1],
      ['html', 'S3 raw HTML', 'blob', 3, 1, 1],
      ['parseq', 'Parse queue', 'queue', 3, 2, 1],
      ['parser', 'Parser workers', 'worker', 2, 2, 1, `CPU-bound. Extract text and links. Normalise URLs before dedupe.`],
      ['text', 'S3 text', 'blob', 2, 3, 1],
      ['dlq', 'Dead-letter queue', 'queue', 0, 2, 2, `After N failed attempts with exponential backoff (SQS visibility timeout), the URL is parked here.`],
      ['dns', 'DNS cache', 'cache', 2, 0, 3],
      ['polite', 'Domain limits + robots (Redis)', 'cache', 1, 0, 3, `Per-domain token bucket (e.g. 1 req/s) and cached robots.txt. If a domain is busy, put the URL back with a delay.`],
      ['urls', 'URL metadata DB', 'data', 1, 3, 3, `Seen URLs (by hash) and content hashes: skip duplicates and mirrors. Max depth stops crawler traps.`],
    ],
    edges: [
      ['seeds', 'frontier', '', 1], ['frontier', 'crawler', '', 1], ['crawler', 'web', 'GET', 1], ['crawler', 'html', 'store', 1],
      ['crawler', 'parseq', '', 1], ['parseq', 'parser', '', 1], ['parser', 'text', 'store text', 1], ['parser', 'frontier', 'new links', 1],
      ['frontier', 'dlq', 'after N retries', 2], ['crawler', 'dns', '', 3], ['crawler', 'polite', 'may I?', 3], ['parser', 'urls', 'seen?', 3],
    ],
    steps: [
      `The pipeline: frontier → fetch → store → parse → new links back into the frontier.`,
      `Fault tolerance: queues with visibility timeouts give retries for free; a DLQ catches the hopeless ones.`,
      `Politeness and efficiency: per-domain rate limits and robots cache, DNS cache, URL and content dedupe.`,
    ],
    deep: [
      [`Is 23k pages/s achievable?`, `At ~2 MB/page that's ~46 GB/s ≈ 370 Gbps. With ~4 Gbps usable per crawler box, ~100 machines. It's network-bound, so crawlers use async I/O with many concurrent fetches per box.`],
      [`Politeness?`, `Fetch and cache robots.txt per domain; a per-domain rate limit in Redis; put URLs from a busy domain back on the queue with a delay. Spread a domain's URLs over time rather than over workers.`],
      [`Duplicates and traps?`, `Hash the normalised URL and check a DB/Bloom filter before enqueueing. Hash page content to skip mirrors. Max depth and per-domain page caps stop infinite calendars and similar traps.`],
      [`Why separate fetch and parse?`, `Different bottlenecks (network vs CPU), different scaling, and a parser bug can be fixed and replayed from S3 without re-crawling.`],
    ],
  },
  {
    id: 'ad-click', title: 'Ad click aggregator', tag: 'Stream processing, idempotency, reconciliation',
    reqs: `Functional
- A user clicks an ad and is redirected to the advertiser's site.
- Advertisers query click counts over time, down to 1-minute granularity.

Non-functional
- 10k clicks/s at peak.
- Queries return in under 1 s.
- Fault tolerant and accurate: no lost clicks, no double counting.
- Data visible within a minute or two.`,
    entities: `Ad: id, advertiser_id, redirect_url
Click: ad_id, impression_id, user, timestamp
AggregatedClicks: ad_id, minute, count`,
    api: `GET /ads/{id}/click?impression=...   -> 302 to advertiser URL (and record the click)
GET /metrics?ad_id=&from=&to=&granularity=minute|hour|day`,
    nodes: [
      ['browser', 'Browser', 'client', 0, 1, 1],
      ['click', 'Click processor', 'service', 1, 1, 1, `Records the click event and returns 302 to the advertiser. Must stay fast: write to the stream, don't aggregate here.`],
      ['kafka', 'Kafka (partition by ad_id)', 'queue', 2, 1, 1, `Durable, replayable (keep days of retention), ordered per partition.`],
      ['flink', 'Flink (1-min windows)', 'worker', 3, 1, 1, `Tumbling 1-minute windows per ad_id; flushes counts to the OLAP store. Checkpoints to survive restarts.`],
      ['olap', 'OLAP store', 'data', 4, 1, 1, `ClickHouse/Pinot/Druid: fast aggregate queries; roll minute rows up into hours/days.`],
      ['query', 'Query service', 'service', 4, 0, 1],
      ['adv', 'Advertiser dashboard', 'client', 3, 0, 1],
      ['dedupe', 'Redis dedupe', 'cache', 1, 2, 2, `Impression ids are signed when the ad is served; a click is counted once per impression id (SET NX with TTL).`],
      ['raw', 'S3 raw events', 'blob', 2, 2, 3],
      ['batch', 'Hourly batch (Spark)', 'worker', 3, 2, 3, `Recomputes exact counts from raw events and corrects the OLAP store if streaming drifted (lost/duplicated events).`],
    ],
    edges: [
      ['browser', 'click', 'click → 302', 1, true], ['click', 'kafka', 'event', 1], ['kafka', 'flink', '', 1], ['flink', 'olap', 'counts', 1],
      ['adv', 'query', '', 1], ['query', 'olap', '', 1],
      ['click', 'dedupe', 'seen impression?', 2], ['kafka', 'raw', 'archive', 3], ['raw', 'batch', '', 3], ['batch', 'olap', 'corrections', 3],
    ],
    steps: [
      `Streaming pipeline: log clicks to Kafka, aggregate per minute in Flink, serve queries from an OLAP store.`,
      `Idempotency: count each impression id once, so retries and bots don't inflate numbers.`,
      `Accuracy: archive raw events and reconcile with a periodic batch job.`,
    ],
    deep: [
      [`Why not store raw clicks and aggregate at query time?`, `10k/s is ~1B rows/day; GROUP BY over that won't return in under a second. Pre-aggregate into minute buckets as the stream flows.`],
      [`A viral ad overloads one Kafka partition?`, `Salt the key for hot ads (ad_id:0..N) so their events spread over partitions, and sum the partial counts downstream.`],
      [`No lost clicks?`, `Kafka replicated with acks=all; Flink checkpoints its offsets and state; if anything fails, replay from the last checkpoint. The batch reconciliation is the final safety net.`],
      [`Top-K ads in the last hour (a common follow-up)?`, `In Flink, keep per-window counts and a heap of the top K per window; or query the OLAP store ordered by count with a LIMIT.`],
    ],
  },
  {
    id: 'job-scheduler', title: 'Distributed job scheduler', tag: 'Two-level scheduling, at-least-once',
    reqs: `Functional
- Schedule jobs: run now, at a given time, or on a cron schedule.
- See the status of executions.

Non-functional
- A job starts within ~2 s of its scheduled time.
- At-least-once execution: a job is never silently dropped.
- Highly available; 10k jobs/s.`,
    entities: `Job: id, task_id, schedule (time or cron), params, owner
Execution: job_id, scheduled_time, status, attempt`,
    api: `POST /jobs                  { task_id, schedule, params } -> { job_id }
GET  /jobs/{id}/executions?status=`,
    nodes: [
      ['client', 'Client', 'client', 0, 1, 1],
      ['api', 'Job API', 'service', 1, 1, 1],
      ['jobs', 'Jobs DB (definitions)', 'data', 2, 0, 1],
      ['execs', 'Executions DB', 'data', 2, 1, 1, `Partition by a time bucket (e.g. hour), sort by scheduled_time + job_id, so "what's due in the next 5 minutes" is a cheap query. A GSI by user for status lookups.`],
      ['workers', 'Workers', 'worker', 4, 3, 1, `Pull from the queue, run the job, write status. For cron jobs, write the next Execution on completion.`],
      ['watcher', 'Watcher (every few min)', 'service', 3, 1, 2, `Queries executions due in the next ~5 minutes and loads them into the delay queue. Jobs created that are due sooner go straight to the queue from the API.`],
      ['queue', 'Delay queue', 'queue', 4, 1, 2, `SQS with per-message delay, or a Redis sorted set by timestamp. Gives second-level precision without hammering the DB.`],
      ['dlq', 'Dead-letter queue', 'queue', 5, 2, 3],
    ],
    edges: [
      ['client', 'api', '', 1], ['api', 'jobs', 'definition', 1], ['api', 'execs', 'first execution', 1],
      ['workers', 'execs', 'status · next cron run', 1],
      ['watcher', 'execs', 'due soon?', 2], ['watcher', 'queue', 'enqueue with delay', 2], ['queue', 'workers', '', 2],
      ['queue', 'dlq', 'after N attempts', 3],
    ],
    steps: [
      `Store job definitions, and one row per execution indexed by when it's due.`,
      `Two-level scheduling: a periodic query pulls soon-due executions into a delay queue for precise timing.`,
      `At-least-once: visibility timeouts and heartbeats re-deliver jobs from dead workers; retries with backoff; DLQ.`,
    ],
    deep: [
      [`Why not poll the DB every second?`, `10k jobs/s means hammering the DB with range queries every second and still being up to a second late. Polling every few minutes plus a delay queue gives precision cheaply.`],
      [`A worker dies mid-job?`, `The message isn't deleted until the job finishes; workers extend the visibility timeout as a heartbeat. If they stop, the message becomes visible and another worker retries it. That's at-least-once, so jobs should be idempotent (or check a status before doing side effects).`],
      [`Retries?`, `Exponential backoff with a max attempts count, then the DLQ and an alert. Status on the Execution row shows attempts.`],
      [`Cron?`, `Store the cron expression on the Job; when an execution completes (or is enqueued), compute the next fire time and insert the next Execution row.`],
    ],
  },
  // ───────────────────────── Practical topics: worked examples, not design rounds
  {
    id: 'sql-joins', practical: true, title: 'SQL joins: the four traps', tag: 'LEFT vs INNER, ON vs WHERE, fan-out, NULL semantics',
    reqs: `You are asked to talk through joins out loud. No editor. It comes up on recruiter calls and again in later rounds, often as "explain a LEFT OUTER JOIN".

What they are actually testing
- Do you know what a LEFT JOIN *guarantees*, not just what it does.
- Can you spot the four ways a join silently returns wrong numbers.
- Do you know when you cannot join at all, and what you do instead.

Talk track: start from "LEFT JOIN keeps every left row", then the ON/WHERE trap, then fan-out breaking SUM, then NULL semantics, then the cross-service case.`,
    entities: `transactions(id, user_id, amount_cents, status, created_at)   -- the left table, the one you must not lose rows from
users(id, name, email, deleted_at)                             -- the right table, may be missing a match

INNER  -> rows with a match on both sides
LEFT   -> every left row; right columns are NULL when there is no match
RIGHT  -> mirror of LEFT (rare; rewrite as LEFT and swap the tables)
FULL   -> every row from both sides`,
    api: `-- 1. Hydrate, keeping every transaction even if the user is gone
SELECT t.id, t.amount_cents, u.name, u.email
FROM transactions t
LEFT JOIN users u ON u.id = t.user_id;

-- 2. Anti-join: users who never transacted
SELECT u.id FROM users u
LEFT JOIN transactions t ON t.user_id = u.id
WHERE t.id IS NULL;                      -- or: WHERE NOT EXISTS (SELECT 1 FROM transactions t WHERE t.user_id = u.id)

-- 3. Totals per user, zeros included
SELECT u.id, COALESCE(SUM(t.amount_cents), 0) AS total
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id AND t.status = 'completed'
GROUP BY u.id;                           -- the status filter is in ON, not WHERE

-- 4. Latest transaction per user (Postgres)
SELECT DISTINCT ON (u.id) u.id, t.id, t.created_at
FROM users u
LEFT JOIN transactions t ON t.user_id = u.id
ORDER BY u.id, t.created_at DESC NULLS LAST;`,
    nodes: [
      ['left', 'transactions (left)', 'data', 0, 1, 1, 'The table whose rows you promised to keep. Decide this first: "which side must survive?" answers which join you need.'],
      ['join', 'LEFT JOIN … ON', 'service', 1, 1, 1, 'ON decides which rows pair up. Filters on the right table belong here — in WHERE they run after the join and delete the NULL-padded rows.'],
      ['right', 'users (right)', 'data', 2, 1, 1, 'May have no match. Those columns come back NULL — that is the whole point of LEFT.'],
      ['where', 'WHERE', 'edge', 1, 2, 2, 'Runs after the join. A predicate on a right-table column here silently turns your LEFT JOIN into an INNER JOIN.'],
      ['fanout', 'one-to-many fan-out', 'queue', 2, 2, 2, 'One left row times N matches = N rows. Any SUM or COUNT over the left table is now multiplied. Aggregate in a subquery first, or COUNT(DISTINCT …).'],
      ['nulls', 'NULL semantics', 'cache', 2, 3, 3, 'COUNT(col) skips NULLs, COUNT(*) does not. NOT IN with a NULL in the list returns no rows at all — use NOT EXISTS.'],
      ['svc', 'users behind an API', 'external', 0, 2, 3, 'No join possible across services. Page the left table, collect distinct ids, batch-fetch, hash join in the app with LEFT semantics (missing user -> null, never drop the row).'],
    ],
    edges: [['left', 'join', '', 1], ['join', 'right', 'ON', 1], ['where', 'join', 'filters after', 2], ['join', 'fanout', 'N matches', 2], ['fanout', 'nulls', '', 3], ['join', 'svc', 'cannot join', 3]],
    steps: [
      `Start from the guarantee. "LEFT JOIN keeps every row on the left; the right columns are NULL when nothing matched." Then say which side must survive — in a ledger it is always the transactions, because a view that silently loses rows is a correctness bug, not a display bug.`,
      `Now the traps. Filter on the right table in WHERE and your LEFT JOIN quietly becomes an INNER JOIN — put it in ON. A one-to-many match multiplies the left rows, so any SUM over them is wrong — aggregate first. And NULLs: COUNT(col) skips them, NOT IN with a NULL returns nothing, so reach for NOT EXISTS.`,
      `Then the case where you cannot join: users live in another service. Page the left table, collect the distinct user_ids on that page, fetch them in one batch call, and hash join in the application — keeping LEFT semantics, so a missing user renders null and the transaction still appears.`,
    ],
    deep: [
      [`What does LEFT JOIN actually guarantee?`, `Every row of the left table appears in the output at least once. If there is no match, the right-hand columns are NULL. "At least once" matters: with a one-to-many match the left row appears N times.`],
      [`Why does a filter on the right table belong in ON, not WHERE?`, `The join runs first and produces NULL-padded rows for unmatched left rows. WHERE runs afterwards, and \`u.status = 'active'\` is NULL for those rows, which is not true, so they are discarded — you silently get an INNER JOIN. In ON, the predicate decides what counts as a match, and unmatched left rows survive.`],
      [`Your SUM is too high after adding a join. Why?`, `Fan-out. The left row matched N rows on the right, so it is now duplicated N times and every per-left-row aggregate is multiplied. Fix: aggregate the right table in a subquery or CTE and join to that, or use COUNT(DISTINCT left.id).`],
      [`NOT IN versus NOT EXISTS versus LEFT JOIN … IS NULL?`, `All three express an anti-join. NOT EXISTS is the safe default. NOT IN is a trap: if the subquery yields a single NULL, the whole predicate is never true and you get zero rows. LEFT JOIN … WHERE right.id IS NULL is fine and sometimes plans better, but it reads worse.`],
      [`COUNT(*) versus COUNT(column)?`, `COUNT(*) counts rows. COUNT(col) counts non-NULL values of that column. After a LEFT JOIN, COUNT(right.id) is the honest "how many matched"; COUNT(*) returns 1 for an unmatched left row because the NULL-padded row still exists.`],
      [`Latest row per group without a window function?`, `In Postgres, DISTINCT ON (user_id) … ORDER BY user_id, created_at DESC is the idiomatic answer and usually the fastest. Portable alternatives: a correlated subquery on MAX(created_at), or ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC) = 1. Mention the tie-break column — created_at alone is not unique.`],
      [`The right table is in another service. Now what?`, `You cannot join. Page the left table on its own index, collect the distinct foreign keys on that page, make one batch call for them, and hash join in memory. Keep LEFT semantics: a missing user becomes null in the payload, and the transaction still appears. One call per page, never one per row — that is the N+1 that eats the latency budget.`],
      [`How do you make a hydrating query fast?`, `A composite index that serves the filter and the ordering together, for example (user_id, created_at DESC, id DESC), so the cursor page is an index range scan with no sort. Then check the plan: you want an index scan feeding a nested loop or hash join, not a sequential scan on the big table.`],
    ],
  },

  {
    id: 'tx-api', practical: true, title: 'Transactions API: hydrate with users', tag: 'JSON contract, N+1, LEFT JOIN across services',
    worked: `Step 1. The version you must not write

The naive hydrate is one query for the page, then one call per row.

\`\`\`python
rows = db.query("SELECT * FROM transactions WHERE user_id=%s "
                "ORDER BY created_at DESC LIMIT 50", uid)
out = []
for r in rows:
    user = users_api.get(r.user_id)     # 50 round trips
    out.append({**r, "user": user})
\`\`\`

50 rows times ~8 ms per call is 400 ms of network before you render anything, against a 200 ms p99 budget for the whole page. Noticing this is most of what the question is testing.

Step 2. If users were in the same database, it is a LEFT JOIN

\`\`\`sql
SELECT t.id, t.amount_cents, t.status, t.created_at, u.name, u.email
FROM transactions t
LEFT JOIN users u ON u.id = t.user_id
WHERE t.user_id = $1
ORDER BY t.created_at DESC, t.id DESC
LIMIT 50;
\`\`\`

LEFT, not INNER. If the user row was deleted, INNER silently drops that transaction, and a ledger that loses rows is a correctness bug rather than a cosmetic one. LEFT gives you name = NULL and the transaction still appears. Say this out loud; it is the point of the exercise.

Step 3. The index is what makes the page fast

\`\`\`sql
CREATE INDEX ON transactions (user_id, created_at DESC, id DESC);
\`\`\`

One index serves the filter, the sort and the tie-break. Postgres walks the range and stops at 50: no sort step, no extra pass to order the rows. Verify it with EXPLAIN — you want an Index Scan, not Seq Scan plus Sort.

Step 4. Cursor pagination, not OFFSET

\`\`\`sql
WHERE t.user_id = $1
  AND (t.created_at, t.id) < ($cursor_created_at, $cursor_id)
ORDER BY t.created_at DESC, t.id DESC
LIMIT 50;
\`\`\`

OFFSET 50 re-counts from the top every time, and if three transactions arrive while the user reads page 1, page 2 repeats rows they already saw. The row-value comparison is a single index seek instead.

id is in the tuple because created_at is not unique: two transactions in the same millisecond would otherwise be skipped or repeated. Encode the cursor opaquely (base64 of the pair) so you can change the scheme later without breaking clients.

Step 5. Users live in another service, so do the join yourself

\`\`\`python
rows  = db.fetch_page(user_id, cursor, limit=50)   # one query
ids   = {r.user_id for r in rows}                  # distinct: 50 rows may be 1 user
users = users_api.get_many(ids)                    # ONE call, not 50
by_id = {u["id"]: u for u in users}

return [{**row_json(r), "user": by_id.get(r.user_id)} for r in rows]
\`\`\`

That is a hash join done in the application: build a dict from the small side, probe it once per row. O(n + m) work instead of O(n) round trips.

\`.get()\` rather than \`[]\` is the entire LEFT semantics in one character. A missing user yields "user": null and the transaction still ships.

Step 6. What happens when the users service is down

Return the page with "user": null rather than failing it. The money data is in your database and it is correct; the name is decoration, so degrade the decoration.

Then the two cheap wins. Cache users in Redis — MGET for the whole page, a few minutes of TTL, delete on update, since names change rarely and staleness is harmless. And serve list endpoints from a read replica, routing a client to the primary for a few seconds after its own write so it reads its own writes.`,
    reqs: `Functional
- List transactions (by user, status, date range), each with its user's name and email embedded.
- Get one transaction by id, hydrated the same way.
- Page through history without duplicates or gaps while new transactions arrive.

Non-functional
- p99 under 200 ms for a 50-row page.
- Users live in another service (another team's DB): you can't JOIN across it.
- Never drop a transaction because its user is missing or the users service is down. A ledger view that silently loses rows is a correctness bug.
- ~5k reads/s, ~500 writes/s; read-heavy, so replicas and caching are on the table.

Talk track: start from the Python hash join (hydrate problem), then the SQL LEFT JOIN, then what changes when users are behind an API.`,
    entities: `Transaction: id "tx_…", user_id, amount_cents, currency, status, created_at
User: id "u_…", name, email
Page: data[], next_cursor (opaque)
Error: { error: { code, message, details } }`,
    api: `GET /v1/transactions?user_id=u_1&status=completed&created_from=2026-01-01&limit=50&cursor=…&expand=user
200
{
  "data": [
    {
      "id": "tx_10",
      "amount": { "value": "25.00", "currency": "USD" },
      "status": "completed",
      "created_at": "2026-01-01T10:00:00Z",
      "user_id": "u_1",
      "user": { "id": "u_1", "name": "Ana", "email": "ana@x.io" }
    },
    { "id": "tx_13", "amount": { "value": "99.00", "currency": "USD" }, "status": "completed",
      "created_at": "2026-01-04T09:12:00Z", "user_id": "u_9", "user": null }
  ],
  "next_cursor": "eyJ0cyI6IjIwMjYtMDEtMDRUMDk6MTI6MDBaIiwiaWQiOiJ0eF8xMyJ9"
}

GET /v1/transactions/{id}?expand=user      -> one transaction, same shape
400 { "error": { "code": "invalid_cursor", "message": "cursor is malformed or expired" } }

Format choices to say out loud: money as a decimal string or integer cents (never a float); ISO 8601 UTC timestamps;
prefixed string ids; "expand" so clients opt in to the join; "user": null, not a missing key, when the user is gone.`,
    nodes: [
      ['client', 'Client', 'client', 0, 1, 1],
      ['gw', 'API gateway', 'edge', 1, 1, 1, `Auth: the caller comes from the token. Enforce that user_id filters are ones this caller may see.`],
      ['tx', 'Transactions service', 'service', 2, 1, 1, `Reads a page from its own DB, then collects the distinct user_ids on the page and hydrates them in one batch: an app-side hash join, LEFT semantics (missing user -> "user": null).`],
      ['txdb', 'Postgres: transactions', 'data', 3, 1, 1, `Index (user_id, created_at DESC, id DESC) serves both the filter and the cursor: WHERE user_id = $1 AND (created_at, id) < ($2, $3) ORDER BY created_at DESC, id DESC LIMIT 50.`],
      ['users', 'Users service', 'service', 2, 2, 2, `GET /users?ids=u_1,u_2,… — one call per page, not one per row (the N+1 problem: 50 rows = 50 round trips = your whole latency budget).`],
      ['udb', 'Users DB', 'data', 3, 2, 2],
      ['ucache', 'Redis user cache', 'cache', 2, 3, 3, `MGET user:{id} for the page; misses go to the service. TTL a few minutes plus delete-on-update events. Names change rarely, so staleness is cheap.`],
      ['replica', 'Read replica', 'data', 4, 1, 3, `List endpoints read from the replica; a client that just wrote reads from the primary (read-your-writes) for a few seconds.`],
    ],
    edges: [
      ['client', 'gw', '', 1], ['gw', 'tx', '', 1], ['tx', 'txdb', 'page by cursor', 1],
      ['tx', 'users', 'batch ?ids=', 2], ['users', 'udb', '', 2],
      ['users', 'ucache', 'MGET', 3], ['txdb', 'replica', 'replication', 3],
    ],
    steps: [
      `One service, one table, cursor pagination. If users were in the same DB this is just a LEFT JOIN.`,
      `Users live elsewhere: fetch the page, then batch-hydrate its users in one call, LEFT semantics.`,
      `Scale reads: cache users, serve lists from a replica, keep read-your-writes on the primary.`,
    ],
    deep: [
      [`LEFT or INNER join, and why does it matter here?`, `LEFT. Every transaction must come back; a missing user becomes "user": null. INNER drops orphan rows (deleted user, bad data, user_id NULL for system transfers) and a statement's totals stop matching the ledger. Same rule in the app-side join: by_id.get(user_id), never skip the row.`],
      [`Join in the DB or in the application?`, `Same database: let Postgres do the LEFT JOIN (one round trip, it picks hash/merge/nested-loop). Different services: you can't, so it's an app-side hash join on a batch. Never one call per row (N+1). Mention GraphQL's DataLoader: the same batching, automated.`],
      [`The users service is slow or down. What do you return?`, `Degrade, don't fail: return the transactions with "user": null and a hint like "partial": ["user"], with a tight timeout (~50 ms) and a circuit breaker on the users call. A 503 for the whole page because a name is missing is the wrong trade for a read API.`],
      [`Should you copy the user's name into the transaction row?`, `Depends on the meaning. A receipt or invoice wants the name as it was at payment time: snapshot it (denormalise on write) and it never changes. A UI showing "current owner" wants it live: hydrate at read. Saying "which one does the business mean?" is the senior answer.`],
      [`Offset or cursor pagination?`, `Cursor on (created_at, id). OFFSET 10000 reads and discards 10000 rows, and inserts between page loads shift rows (duplicates or gaps). The id tie-break makes the order total. Keep the cursor opaque (base64 JSON) so you can change it later.`],
      [`How do you design the JSON for money and time?`, `amount_cents integer or a decimal string plus a currency code; floats can't represent 0.10. Timestamps in UTC ISO 8601 with Z; let the client localise. Enum strings for status, documented, and clients must tolerate new values.`],
      [`Versioning and evolving the response?`, `Additive changes only within /v1 (new fields, new expand options). Removing or renaming is /v2. Clients ignore unknown fields. The expand parameter keeps the default payload small and the join opt-in.`],
      [`Consistency between the transaction and its user?`, `They're read at slightly different moments from different stores, so a page can show a name that changed a second ago: fine for display. If you need one consistent view (an export), read both from one snapshot (same DB, REPEATABLE READ) or use the snapshotted name.`],
    ],
  },
  {
    id: 'pg-consistency', practical: true, title: 'Payments ledger on Postgres: consistency', tag: 'Isolation, idempotency, replication, outbox',
    reqs: `Functional
- Transfer money between two accounts.
- Read an account's balance and its history.
- Notify other systems (fraud, email, analytics) of every transfer.

Non-functional
- Never lose a committed transfer, never apply one twice, never overdraw.
- Strong consistency on the write path (CP); history reads may lag by a second.
- ~2k transfers/s, ~50k reads/s; survive the loss of the primary with no data loss.

This is the "Postgres and consistency" design: expect most of the time to go to the deep dives below.`,
    entities: `accounts(id, currency, balance_cents CHECK (balance_cents >= 0), version)
transfers(id, idempotency_key UNIQUE, from_id, to_id, amount_cents, status, created_at)
ledger_entries(id, transfer_id, account_id, amount_cents)   -- double entry: each transfer writes +x and -x, sum is always 0
outbox(id, topic, payload jsonb, created_at, published_at)`,
    api: `POST /v1/transfers
Idempotency-Key: 7f9c…   (client-generated, reused on every retry)
{ "from": "acc_1", "to": "acc_2", "amount_cents": 2500, "currency": "USD" }
201 { "id": "tr_88", "status": "completed" }
409 { "error": { "code": "insufficient_funds" } }

GET /v1/accounts/{id}/balance            -> { "balance_cents": 7500, "as_of": "…" }
GET /v1/accounts/{id}/entries?cursor=…   -> paged history

The transaction, in one statement block:
BEGIN;
  INSERT INTO transfers (... idempotency_key ...) ON CONFLICT (idempotency_key) DO NOTHING RETURNING id;   -- 0 rows: a retry, return the stored result
  UPDATE accounts SET balance_cents = balance_cents - 2500 WHERE id = 'acc_1' AND balance_cents >= 2500;  -- 0 rows: insufficient funds, ROLLBACK
  UPDATE accounts SET balance_cents = balance_cents + 2500 WHERE id = 'acc_2';
  INSERT INTO ledger_entries ... (-2500 acc_1), (+2500 acc_2);
  INSERT INTO outbox (topic, payload) VALUES ('transfer.completed', ...);
COMMIT;`,
    nodes: [
      ['client', 'Client', 'client', 0, 1, 1],
      ['api', 'Payments API', 'service', 1, 1, 1, `Stateless. Opens one DB transaction per transfer; retries the whole transaction on serialization failure (SQLSTATE 40001) or deadlock (40P01).`],
      ['pg', 'Postgres primary', 'data', 2, 1, 1, `Accounts, transfers, ledger entries and the outbox in one database, so one ACID transaction covers all of them.`],
      ['sync', 'Sync standby', 'data', 3, 0, 2, `synchronous_standby_names = 'ANY 1 (s1, s2)': COMMIT returns only after a standby has the WAL. Promoting it loses nothing. Costs one network round trip per commit.`],
      ['replica', 'Async read replica', 'data', 3, 2, 2, `Serves history and dashboards. Lags by ms to seconds: never used for a balance check before a debit.`],
      ['relay', 'Outbox relay', 'worker', 2, 3, 3, `Polls the outbox (or Debezium reads the WAL) and publishes each row, then marks it published. At-least-once: consumers dedupe by event id.`],
      ['kafka', 'Kafka', 'queue', 3, 3, 3],
      ['consumers', 'Fraud / email / analytics', 'service', 4, 3, 3],
    ],
    edges: [
      ['client', 'api', 'Idempotency-Key', 1], ['api', 'pg', 'one transaction', 1],
      ['pg', 'sync', 'sync WAL', 2], ['pg', 'replica', 'async WAL', 2], ['api', 'replica', 'history reads', 2],
      ['pg', 'relay', 'outbox rows', 3], ['relay', 'kafka', '', 3], ['kafka', 'consumers', '', 3],
    ],
    steps: [
      `One Postgres primary, one transaction per transfer: conditional debit, credit, ledger entries, idempotency key.`,
      `Durability and reads: a synchronous standby for zero-loss failover, async replicas for history.`,
      `Tell other systems without a dual write: the transactional outbox, relayed to Kafka.`,
    ],
    deep: [
      [`Two transfers debit the same account at once. How do you prevent overdraft?`, `- Conditional update: UPDATE … SET balance = balance - x WHERE id = $1 AND balance >= x. The row lock serialises the two; the second sees the new balance and may update 0 rows.
- Or SELECT … FOR UPDATE on both accounts, then check and write. Lock them in a fixed order (lower id first) or two opposite transfers deadlock.
- Or SERIALIZABLE and retry on 40001.
- Belt and braces: CHECK (balance_cents >= 0).`],
      [`Explain Postgres isolation levels and which anomalies each allows.`, `- Read Committed (default): each statement sees a fresh snapshot. A read-then-write in app code can lose an update.
- Repeatable Read is snapshot isolation: one snapshot per transaction, and concurrent updates of the same row fail with 40001. Write skew is still possible: two doctors each check "someone else is on call", then both go off.
- Serializable (SSI) detects that too and aborts one; the app must retry.
- Say what you'd pick: Read Committed plus conditional updates or row locks for this ledger; Serializable when invariants span rows you can't lock.`],
      [`The client times out and retries. Did the money move twice?`, `No: the Idempotency-Key is UNIQUE in the same transaction as the transfer. A retry hits ON CONFLICT and gets the stored result. A retry that races the original blocks on the unique index until the first commits or aborts. Keep keys ~24 h. This is what makes "at-least-once" requests behave like exactly-once.`],
      [`How do you publish an event "after commit" without losing or inventing one?`, `The dual-write problem: commit then publish can crash in between (event lost), and publishing first can announce a transfer that rolls back. Transactional outbox: write the event row in the same transaction, and a relay publishes it after commit. Or CDC on the WAL (Debezium, logical decoding). Delivery is at-least-once, so consumers are idempotent.`],
      [`A user transfers, then immediately loads history from a replica and it's not there. Fix it.`, `Read-your-writes. Options:
- Route that user's reads to the primary for a few seconds after a write.
- Return the commit LSN (pg_current_wal_lsn()) to the client and have the replica wait until pg_last_wal_replay_lsn() >= it.
- Read the just-written object from the primary and lists from replicas.
Monotonic reads: pin a session to one replica.`],
      [`The primary dies. What can you lose, and how do you avoid split brain?`, `With async replication, promoting a replica loses whatever WAL it hadn't received: committed, acknowledged transfers gone. Synchronous commit to a quorum (ANY 1) means a promoted standby has everything.
Split brain: the old primary comes back still accepting writes. Use a consensus-backed failover manager (Patroni with etcd or Consul leader lease) and fence the old primary: STONITH, or it demotes itself when it loses the lease. Clients find the leader through the manager or a VIP, never a hard-coded host.`],
      [`One primary can't take the write load. Now what?`, `First: batch, tune, partition tables, PgBouncer. Then shard by account_id (Citus or app-level). Transfers inside a shard stay one ACID transaction.
Cross-shard transfers are distributed transactions:
- 2PC (PREPARE TRANSACTION / COMMIT PREPARED): atomic, but a stuck coordinator holds locks.
- A saga: debit with a "pending" entry, credit, and compensate with a reversing entry on failure. It's append-only, so it's auditable.
Say which: most payment systems pick the saga plus reconciliation.`],
      [`CAP / PACELC: where does this system sit?`, `The write path is CP: during a partition, the side without the primary refuses writes rather than risk a double spend. Reads of history are allowed to be stale (they favour availability and latency). PACELC: even with no partition we pay latency (the sync standby) for consistency on writes.`],
      [`Why not order transfers by created_at?`, `Wall clocks differ across machines and jump (NTP). Two app servers can stamp out of order. Use the DB's sequence or commit order (LSN) for ordering; created_at is for display. Across shards you'd need hybrid logical clocks or a sequencer if a global order matters.`],
      [`Store the balance, or compute it from ledger entries?`, `Both: the entries are the truth (append-only, never updated); the balance column is a cache updated in the same transaction so reads and overdraft checks are O(1). A nightly reconciliation checks balance = SUM(entries) and that every transfer's entries sum to 0.`],
      [`What operational Postgres issues bite a system like this?`, `- Long transactions hold back VACUUM (bloat) and keep locks: set statement_timeout and idle_in_transaction_session_timeout.
- Connection limits: PgBouncer in transaction mode (watch session-level features).
- Hot rows (one merchant account credited by everyone): split it into N sub-accounts and sum them on read.
- Index the foreign keys you join and delete by.`],
    ],
  },
  {
    id: 'search-api', practical: true, title: 'Improve search for a web app', tag: 'REST contract → Postgres FTS → Elasticsearch',
    reqs: `Functional
- Users search their records (customers, invoices, transactions) by free text, with filters (type, status, date and amount ranges), sort and facet counts.
- Type-ahead suggestions as they type.

Non-functional
- Type-ahead p99 under 100 ms; full search under 300 ms.
- Results are always tenant-scoped (a customer never sees another's data).
- New or edited records searchable within ~5 s.
- ~50M documents across tenants; ~1k searches/s at peak.

Starting point (the usual interview setup): the endpoint exists, does WHERE name ILIKE '%acme%', and gets slower every month.`,
    entities: `SearchDocument: id, tenant_id, type, title, body, status, amount_cents, created_at, updated_at
Query: q, filters, sort, page
Hit: id, type, title, snippet (highlighted), score
Facet: field -> {value: count}`,
    api: `POST /v1/search                          (POST: the filter object is too rich for a query string; GET /v1/search?q=… for simple, cacheable, shareable URLs)
{
  "q": "acme invoice",
  "filters": {
    "type": ["invoice"],
    "status": ["paid", "open"],
    "created_at": { "gte": "2026-01-01" },
    "amount_cents": { "gte": 10000 }
  },
  "sort": [{ "field": "created_at", "dir": "desc" }],      // default: relevance
  "facets": ["status", "type"],
  "page": { "size": 20, "cursor": null },
  "fields": ["id", "type", "title", "created_at"]          // sparse fieldset: smaller payload
}
200
{
  "hits": [
    { "id": "inv_42", "type": "invoice", "title": "ACME Corp – INV-0042",
      "snippet": "… <em>ACME</em> <em>invoice</em> for March …", "score": 7.2, "created_at": "2026-03-01T00:00:00Z" }
  ],
  "facets": { "status": { "paid": 120, "open": 8 }, "type": { "invoice": 128 } },
  "total": { "value": 128, "relation": "eq" },             // "gte" when counting stops early
  "next_cursor": "…",
  "took_ms": 23
}

GET /v1/search/suggest?q=acm&limit=8  -> { "suggestions": [{ "text": "ACME Corp", "type": "customer", "id": "cus_7" }] }
400 { "error": { "code": "invalid_filter", "field": "filters.amount_cents", "message": "gte must be an integer" } }`,
    nodes: [
      ['client', 'Browser', 'client', 0, 1, 1, `Debounce type-ahead (~150 ms) and cancel stale requests with AbortController, so a slow old response can't overwrite a newer one.`],
      ['api', 'Search API', 'service', 1, 1, 1, `Validates the request against a whitelist of filterable and sortable fields, always adds tenant_id from the token, and turns the JSON into a query. Never string-concatenates SQL.`],
      ['pg', 'Postgres', 'data', 2, 1, 1, `Today: ILIKE '%acme%'. A leading wildcard can't use a B-tree index, so it's a sequential scan of every row, getting slower as the data grows.`],
      ['pgidx', 'tsvector GIN + pg_trgm', 'data', 2, 0, 2, `Step 1 fix, no new infrastructure: a generated tsvector column with a GIN index for words (websearch_to_tsquery, ts_rank), and a pg_trgm GIN index for substrings and typos. Usually good to ~10M rows per table.`],
      ['cache', 'Redis', 'cache', 1, 2, 3, `Caches suggestions and popular queries per tenant for a short TTL. The cache key is the normalised request plus tenant.`],
      ['kafka', 'CDC stream', 'queue', 3, 1, 3, `Debezium reads the Postgres WAL: every insert or update becomes an event. No dual writes from the app.`],
      ['indexer', 'Indexer', 'worker', 3, 2, 3, `Builds the search document (joins in customer name and so on), upserts by id, and is idempotent. Reindex = build a new index and swap the alias.`],
      ['es', 'Elasticsearch', 'data', 2, 2, 3, `Relevance (BM25, boosts), facets (aggregations), fuzzy and edge n-gram type-ahead, search_after pagination. Routing by tenant_id keeps a tenant on few shards.`],
    ],
    edges: [
      ['client', 'api', 'JSON query', 1], ['api', 'pg', 'ILIKE (slow)', 1],
      ['pg', 'pgidx', 'GIN', 2],
      ['api', 'cache', 'suggest', 3], ['pg', 'kafka', 'WAL', 3], ['kafka', 'indexer', '', 3], ['indexer', 'es', 'upsert', 3], ['api', 'es', 'search', 3],
    ],
    steps: [
      `Where it starts: a JSON contract in front of ILIKE on Postgres. Fix the contract first, it outlives the backend.`,
      `Cheapest real fix: full-text and trigram GIN indexes in the same Postgres.`,
      `When relevance, facets or scale outgrow Postgres: Elasticsearch fed by CDC, plus a cache for type-ahead.`,
    ],
    deep: [
      [`Before any infrastructure: what do you change in the request/response format?`, `- Make the contract explicit: q, a typed filter object, whitelisted sort fields, a page size cap (max 100), and cursor pagination instead of page=500.
- Return only the fields the list shows (sparse fieldsets) plus a highlighted snippet.
- Make total approximate ("relation": "gte"): exact counts are expensive.
- Separate /suggest from /search: different latency, different index.
- A stable contract means you can swap ILIKE → FTS → Elasticsearch behind it without touching the client.`],
      [`Why is ILIKE '%term%' slow, and what does Postgres offer instead?`, `A B-tree index only helps a fixed prefix (LIKE 'acme%'). A leading wildcard scans every row.
- Full-text search: to_tsvector in a generated column plus a GIN index, with websearch_to_tsquery for user input, ts_rank to order, and ts_headline for snippets. It handles stemming ("invoices" matches "invoice").
- pg_trgm: a GIN trigram index makes ILIKE '%acm%' and similarity() (typos) index-assisted.
Check with EXPLAIN ANALYZE that you get a Bitmap Index Scan, not a Seq Scan.`],
      [`When do you move to Elasticsearch / OpenSearch, and what does it cost you?`, `Move when you need tunable relevance (field boosts, synonyms, per-language analysers), facets over large result sets, fuzzy type-ahead at scale, or the search load starts hurting the OLTP database.
Cost: a second system to run, eventual consistency (index lag), a reindex pipeline, and mapping migrations. Say you'd start with Postgres FTS and set the trigger for moving.`],
      [`How do you keep the index in sync with the database?`, `Not dual writes from the app (one succeeds, one fails, and they diverge). Use CDC from the WAL (Debezium) or a transactional outbox, then an idempotent indexer that upserts by id with the row's updated_at or version (drop older versions).
Deletes become tombstones. A nightly job compares counts or checksums per tenant. Freshness is index lag, so monitor it.`],
      [`Multi-tenant: how do you make sure nobody sees another tenant's data?`, `The tenant comes from the auth token, never the request body. The API always adds a tenant_id filter, as a non-scoring filter clause in Elasticsearch or a WHERE in Postgres (row-level security is a good backstop).
In Elasticsearch, route by tenant_id. A huge tenant can get its own index. Permissions inside a tenant (who can see which invoices) become a filter field in the document.`],
      [`Type-ahead under 100 ms?`, `- Separate suggest endpoint and index: edge n-grams or the completion suggester in Elasticsearch, or pg_trgm / prefix tsquery ('acm:*') in Postgres.
- Client side: debounce 100–200 ms and cancel in-flight requests.
- Cache popular prefixes per tenant.
- Return ~8 items with only id, text and type.
- Measure p99 at the API, not the database.`],
      [`Deep pagination?`, `OFFSET 10000 makes the engine collect and sort 10020 hits. Use cursors: search_after with a point-in-time in Elasticsearch, or a keyset (score, id) / (created_at, id) in Postgres. Most products cap results at a few hundred and push users to refine filters.`],
      [`How do you know search got better?`, `- Track the zero-result rate, click-through on the top 3, time to click, and query reformulations.
- Keep a judged query set (NDCG / MRR) to run offline before a ranking change.
- A/B test boosts.
- Log queries, with privacy in mind, to find synonyms and missing fields.`],
    ],
  },
  {
    id: 'accounting-reports', practical: true, title: 'Slow custom reports (accounting)', tag: 'Diagnose, pre-aggregate, async jobs, OLAP',
    reqs: `Functional
- Users define custom reports over their ledger: group by account, month, entity or tag; filter by period and dimensions; measures like sum, count and balance.
- View results in the app; export to CSV/XLSX.

Non-functional
- Today: big tenants wait 2–10 minutes and requests time out. Target: common reports under 2 s; huge ones async with progress.
- Numbers must reconcile exactly with the ledger (debits = credits, totals tie out). Accounting can't be "roughly right".
- Closed periods are immutable after month-end close.
- 5 years of ledger, ~500M entries, thousands of tenants; reports must not slow down the transactional workload.`,
    entities: `ledger_entries(id, tenant_id, account_id, amount_cents, currency, posted_at, period, dims jsonb)
report_definitions(id, tenant_id, spec jsonb)
report_runs(id, definition_id, status, progress, as_of, result_url, error)
monthly_balances(tenant_id, account_id, period, dims_key, debit_cents, credit_cents)   -- the rollup`,
    api: `POST /v1/reports                       { "name": "P&L by month", "spec": { … } } -> { "id": "rep_5" }
POST /v1/reports/rep_5/runs             -> 202 { "run_id": "run_91", "status": "queued" }
GET  /v1/report-runs/run_91             -> { "status": "running", "progress": 0.4 }
                                        -> { "status": "done", "as_of": "2026-10-23T08:00:00Z", "result_url": "https://…presigned…" }
GET  /v1/reports/rep_5/preview?limit=100  (synchronous, served from rollups)

spec:
{
  "rows": ["account"], "columns": ["month"],
  "measures": [{ "fn": "sum", "field": "amount_cents" }],
  "filters": { "period": { "gte": "2025-01", "lte": "2025-12" }, "dims.entity": ["US"] },
  "currency": "USD"
}`,
    nodes: [
      ['client', 'Client', 'client', 0, 1, 1],
      ['api', 'Reports API', 'service', 1, 1, 1, `Validates the spec against whitelisted dimensions and measures, then compiles it into a parameterised query. Rejects specs whose estimated cardinality or cost is too large for a synchronous preview.`],
      ['pg', 'Postgres OLTP', 'data', 2, 1, 1, `Today the report is a GROUP BY over 500M rows on the primary: sequential scans, sorts spilling to disk, and contention with live writes.`],
      ['replica', 'Replica + rollups', 'data', 2, 2, 2, `Reports read a replica, never the primary. monthly_balances holds one row per tenant × account × period × dims: thousands of rows instead of millions of entries.`],
      ['queue', 'Job queue', 'queue', 1, 3, 2, `Large runs return 202 and a run id. Per-tenant concurrency limits, so one tenant's 5-year export can't starve everyone.`],
      ['worker', 'Report workers', 'worker', 2, 3, 2, `Run the compiled query at one snapshot (REPEATABLE READ or an as_of), stream rows with a cursor or COPY, and write CSV to S3.`],
      ['s3', 'S3 results', 'blob', 3, 3, 2, `Results served by presigned URL. Cached by (spec hash, data version), so re-running an unchanged report is free.`],
      ['olap', 'Columnar warehouse', 'data', 4, 2, 3, `ClickHouse, BigQuery or Snowflake, fed by CDC. Columnar storage and vectorised scans turn ad-hoc group-bys over hundreds of millions of rows into seconds. Show "data as of".`],
    ],
    edges: [
      ['client', 'api', '', 1], ['api', 'pg', 'GROUP BY 500M rows', 1],
      ['api', 'replica', 'preview', 2], ['api', 'queue', 'big runs', 2], ['queue', 'worker', '', 2], ['worker', 'replica', 'snapshot read', 2], ['worker', 's3', 'CSV', 2],
      ['pg', 'olap', 'CDC', 3], ['worker', 'olap', 'ad-hoc', 3],
    ],
    steps: [
      `Where it hurts: custom report specs compiled to one big aggregate on the transactional primary.`,
      `Get off the primary: rollup tables on a replica for fast previews; async jobs to S3 for big runs.`,
      `When ad-hoc slicing outgrows rollups: a columnar warehouse fed by CDC.`,
    ],
    deep: [
      [`A user says "my report is slow". What do you do first?`, `Measure before you redesign.
- pg_stat_statements for the worst queries; EXPLAIN (ANALYZE, BUFFERS) on one.
- Look for Seq Scans on ledger_entries, sorts or hashes spilling (work_mem), filters on dims->>'entity' with no index, and nested loops over millions of rows.
- In the report code, look for N+1 queries per row and fetching everything to aggregate in Python.
- Find out which tenants and specs: it's usually the top 1% of tenants and a few report shapes.`],
      [`Quick wins inside Postgres?`, `- A composite index (tenant_id, posted_at) covering account_id and amount_cents (INCLUDE), so the scan is index-only.
- Partition ledger_entries by month: a period filter prunes partitions, and old partitions are effectively read-only.
- A BRIN index on posted_at for append-ordered data.
- An expression or GIN index for the dims filters you allow.
- Run reports on a replica, with statement_timeout, so nothing ties up the primary.`],
      [`How do pre-aggregates make this fast, and how do you keep them right?`, `Accounting maths is additive: a balance is a sum of monthly sums. Keep monthly_balances (tenant, account, period, dims_key) and answer most reports from thousands of rows.
- Closed periods never change, so compute them once at close and cache forever.
- For the open period, update incrementally: in the posting transaction, or a job reading CDC, or recompute just the open month.
- A materialized view with REFRESH MATERIALIZED VIEW CONCURRENTLY works when nightly is fresh enough.
- A reconciliation job checks rollup = SUM(entries) per tenant and period.`],
      [`Why make big reports async, and what does the API look like?`, `A 10-minute HTTP request dies on load-balancer timeouts and retries pile more load on.
- POST returns 202 with a run id.
- Workers run it, report progress, and write to S3. The client polls or gets a webhook or email, then downloads via a presigned URL.
- Runs can be cancelled.
- Identical runs are de-duplicated by (spec hash, data version).
- Exports stream (server-side cursor or COPY TO) instead of loading everything into memory.`],
      [`How do you guarantee the numbers tie out?`, `- Run each report at one consistent snapshot (a REPEATABLE READ transaction, or an as_of timestamp or LSN) and print "as of" on it.
- Amounts are integer cents, rounded once at the end, per currency.
- Convert FX at the rate for the posting date, from a rates table, and don't mix currencies without converting.
- Self-checks: debits = credits, the trial balance sums to 0, and the report total equals the ledger total for the filter.
- Closed periods are locked, so last year's P&L never changes after the fact.`],
      [`When do you introduce a warehouse (OLAP), and what changes?`, `When users want arbitrary dimensions that rollups can't anticipate, or large scans are a daily norm.
- A columnar store (ClickHouse, BigQuery, Snowflake) reads only the columns used, compressed, and vectorised.
- It's fed by CDC, so it's eventually consistent: show the data's freshness.
- Postgres stays the system of record. Official statements come from the closed-period rollups that are reconciled against it.`],
      [`Custom reports are user-defined. How do you keep them safe and fair?`, `- Never build SQL from strings. Compile the spec from a whitelist of dimensions and measures into a parameterised query.
- Cap group-by cardinality and date range for synchronous runs. Estimate cost (EXPLAIN) and route expensive ones to the async queue.
- Per-tenant concurrency limits and priorities.
- Query timeouts.
- Tenant isolation in every generated query, enforced by row-level security as a backstop.`],
      [`What would you cache, and how do you invalidate it?`, `Cache results keyed by (tenant, spec hash, data version), where data version is the latest posting id or LSN for that tenant and period range.
- Closed-period results never invalidate.
- Open-period results invalidate when a posting lands in the range, or carry a short TTL with "as of".
- Dashboards that refresh every minute hit the cache, not the database.`],
    ],
  },
  {
    id: 'react-context', practical: true, title: 'React Context and performance', tag: 'Why every consumer re-renders, and the fixes',
    reqs: `Scenario
- A dashboard keeps everything in one AppContext: { user, theme, filters, searchQuery, setters }.
- Typing in the search box makes the whole app lag. The profiler shows the header, sidebar and a 2,000-row table re-rendering on every keystroke.

What they want you to explain
- Exactly when a context consumer re-renders, and why React.memo doesn't stop it.
- How to fix it, in order of cost.
- When Context is the wrong tool, and what libraries (Redux, Zustand, use-context-selector) do differently.`,
    entities: `Provider: <Ctx.Provider value={…}>; the value is compared with Object.is on every render
Consumer: any component calling useContext(Ctx); re-renders when the value changes, whatever field it reads
React.memo: skips a re-render when props are shallow-equal, but not when its own context changes
External store: state outside React; components subscribe with selectors (useSyncExternalStore)`,
    api: `// The bug
const AppCtx = createContext(null);
function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [query, setQuery] = useState('');
  // A new object on every render: every useContext(AppCtx) re-renders on every keystroke
  return <AppCtx.Provider value={{ user, setUser, query, setQuery }}>{children}</AppCtx.Provider>;
}

// Fix 1: a stable value (helps when the provider re-renders for other reasons)
const value = useMemo(() => ({ user, setUser, query, setQuery }), [user, query]);

// Fix 2: split by update frequency, and split state from setters
const UserCtx = createContext(null);       // changes on login
const QueryCtx = createContext('');        // changes per keystroke: only the search box and results read it
const QueryDispatch = createContext(null); // setQuery is stable: writers never re-render

// Fix 3: colocate. Keep the input's text local; publish a debounced or deferred value
const deferred = useDeferredValue(query);

// Fix 4: an external store with selectors: re-render only when the selected slice changes
const useStore = create(set => ({ query: '', setQuery: q => set({ query: q }) }));   // Zustand
const query = useStore(s => s.query);`,
    nodes: [
      ['provider', 'AppProvider', 'service', 2, 0, 1, `Owns the state. When it re-renders, it creates a new value object, and React re-renders every consumer below it.`],
      ['value', 'value={{…}} new each render', 'data', 3, 0, 1, `Compared by Object.is: a fresh object literal is never equal to the last one, so every consumer re-renders.`],
      ['header', 'Header useContext', 'service', 1, 1, 1, `Reads only user, yet re-renders on every keystroke, because it subscribes to the whole value.`],
      ['table', 'Table useContext', 'service', 2, 1, 1, `2,000 rows re-render per keystroke: that's the lag.`],
      ['search', 'SearchBox useContext', 'service', 3, 1, 1],
      ['rows', 'React.memo(Row)', 'cache', 2, 2, 2, `Memo with stable props (useCallback handlers, stable keys) stops the rows from re-rendering when the table does. It doesn't help a component that itself calls useContext.`],
      ['split', 'UserCtx | QueryCtx | Dispatch', 'data', 1, 2, 2, `Split contexts: the header reads UserCtx and never sees keystrokes. The search box writes through a stable dispatch context.`],
      ['store', 'Store + selectors', 'data', 4, 2, 3, `Zustand, Redux or useSyncExternalStore: the store reference is stable, and each component subscribes to a slice. Only components whose slice changed re-render.`],
    ],
    edges: [
      ['provider', 'value', '', 1], ['provider', 'header', '', 1], ['provider', 'table', '', 1], ['provider', 'search', '', 1],
      ['table', 'rows', 'props', 2], ['header', 'split', 'reads user only', 2],
      ['search', 'store', 'setQuery', 3], ['store', 'table', 'select(query)', 3],
    ],
    steps: [
      `One context, one object value: every consumer re-renders on every change, whatever it reads.`,
      `Split contexts by update frequency, separate setters, memo the expensive leaves.`,
      `High-frequency shared state goes to an external store; components subscribe to slices.`,
    ],
    deep: [
      [`When exactly does a context consumer re-render?`, `When the nearest Provider's value changes by Object.is, every component that calls useContext for that context re-renders, even if the field it uses didn't change. There is no built-in selector: useContext(Ctx).user still subscribes to the whole value.
It also re-renders, as usual, when its parent re-renders, unless it's wrapped in memo with equal props.`],
      [`Why doesn't React.memo fix it?`, `memo compares props. A context change is not a prop change: React schedules the consumer directly, skipping memo. Memo helps the children below a consumer (pass them stable props), not the consumer itself.`],
      [`Why does the whole tree re-render, not just consumers?`, `Two separate causes:
1. Every consumer re-renders when the value changes.
2. Every child created inside the provider's render re-renders whenever the provider's state changes.
Fix 2 with the children pattern: <AppProvider>{children}</AppProvider>. The children elements were created by the parent, so they keep their identity, and only real consumers re-render.`],
      [`Rank the fixes from cheapest to heaviest.`, `1. useMemo the value object and useCallback the functions (or pass setState directly: it's stable).
2. Split contexts: by update frequency (theme and user vs search query) and state vs dispatch.
3. Colocate fast state: keep input text local and share a debounced or useDeferredValue copy; useTransition for the expensive update.
4. Memo the expensive subtrees and virtualise long lists (react-window).
5. An external store with selectors (Zustand, Redux Toolkit, Jotai) or use-context-selector.
The React Compiler auto-memoises, which shrinks 1 and 4, but not the context fan-out itself.`],
      [`Is Context a state-management library?`, `No, it's dependency injection: a way to pass a value down without prop drilling. It's great for low-frequency, app-wide values (theme, locale, auth user, a service client) and poor for high-frequency or large shared state, because it has no selective subscription.`],
      [`How do Redux / Zustand avoid the problem if they also use Context?`, `react-redux puts the store object in context, and that reference never changes, so context never triggers re-renders. Components subscribe to the store with useSelector, which runs the selector after each dispatch and re-renders only if the result changed (by reference). Zustand skips context entirely: a module-level store plus useSyncExternalStore with a selector.`],
      [`How do you prove the fix worked?`, `- React DevTools Profiler: record a keystroke, then check which components rendered and why ("Context changed", "Props changed"). Turn on "Highlight updates".
- Compare commit durations before and after.
- Measure in a production build: dev mode, StrictMode double renders and DevTools all skew timings.`],
      [`useDeferredValue vs debounce for the search box?`, `Debounce delays the update by a fixed time, so even a fast machine waits. useDeferredValue keeps the input responsive (urgent update) and renders the expensive results with the deferred value at lower priority, which React can interrupt. Pair it with a memoised results list so the deferred render actually skips work. Debouncing is still right for network calls.`],
    ],
  },
];

CARDS.push(
  ['sysdesign', 'Name the delivery framework steps in order.', `Requirements (functional + non-functional) → core entities → API → (data flow) → high-level design → deep dives.`],
  ['sysdesign', 'What makes a non-functional requirement "good"?', `Quantified and specific to this system: "redirect p99 < 100 ms", "never double-book a seat", "10k clicks/s". Plus an explicit CAP choice.`],
  ['sysdesign', 'Consistency or availability: ticket booking, news feed, chat delivery, payments, likes count?', `Booking: consistency. Feed: availability. Chat: availability (with guaranteed eventual delivery). Payments: consistency. Likes: availability.`],
  ['sysdesign', 'Polling vs long polling vs SSE vs WebSockets?', `Polling: simple, wasteful, laggy. Long polling: server holds the request until data arrives. SSE: one-way server → client over HTTP, auto-reconnect; great for feeds, live scores, seat maps. WebSockets: bidirectional, stateful connections; chat, games, collaboration. Needs L4/sticky load balancing.`],
  ['sysdesign', 'How do you stop two users booking the same seat?', `Make the DB the final guard: conditional UPDATE … WHERE status='available' (check rows affected), SELECT … FOR UPDATE, or optimistic concurrency with a version column. A Redis lock with TTL can hold seats during checkout but isn't the only guard.`],
  ['sysdesign', 'Optimistic vs pessimistic concurrency?', `Pessimistic: lock first (FOR UPDATE), safe under high contention, risks waits/deadlocks. Optimistic: read version, write WHERE version = v, retry on conflict; best when conflicts are rare.`],
  ['sysdesign', 'Ways to scale reads, in the order you reach for them?', `Indexes → read replicas → caching (Redis/CDN) → denormalise or precompute (e.g. feeds) → shard.`],
  ['sysdesign', 'Ways to scale writes?', `Shard by a key that spreads load; batch; buffer bursts in a queue; split hot keys (key:0..N) and sum on read; pick a write-optimised store (Cassandra/LSM).`],
  ['sysdesign', 'Cache-aside vs write-through vs write-behind?', `Cache-aside: app reads cache, on miss reads DB and fills cache (most common). Write-through: write cache and DB together (fresh, slower writes). Write-behind: write cache, flush later (fast, can lose data).`],
  ['sysdesign', 'What breaks with caches and how do you handle it?', `Stale data (TTL, invalidate on write), thundering herd on a hot miss (request coalescing / locks), hot keys (replicate the key), cold start after restart (warm-up).`],
  ['sysdesign', 'How do large file uploads work in a good design?', `Presigned URLs straight to S3, multipart chunks uploaded in parallel and resumable, S3 event notification updates metadata, downloads via CDN with signed URLs.`],
  ['sysdesign', 'Pattern for a request that takes minutes (video transcode, report)?', `Return 202 + job id immediately, enqueue the work, workers process, client polls or gets notified (webhook/SSE/push). Retries and a DLQ for failures.`],
  ['sysdesign', 'When do you need a workflow engine (Temporal, Step Functions)?', `Multi-step processes that must survive crashes and have waits/timeouts: order fulfilment, ride lifecycle, payments with compensations (saga).`],
  ['sysdesign', 'Postgres vs DynamoDB vs Cassandra: one line each.', `Postgres: relational, ACID transactions, joins; scales well vertically + replicas. DynamoDB: managed key-value/document, predictable latency, design around partition key + GSIs. Cassandra: wide-column, very high write throughput, tunable consistency, query-first schema.`],
  ['sysdesign', 'What is Kafka good for, and how does it scale?', `Durable ordered log: event streams, decoupling, replay. Topics split into partitions (order only within one); consumer groups give each partition to one consumer. Scale = more partitions.`],
  ['sysdesign', 'How does a geospatial index find nearby drivers?', `Geohash: encode lat/lng to a string where shared prefix = nearby; query the cell and its neighbours (Redis GEOSEARCH). Quadtree: recursive split by density. H3: hexagonal cells.`],
  ['sysdesign', 'Consistent hashing: what problem and how?', `Spreading keys over N nodes so adding/removing a node moves only ~1/N of keys. Nodes and keys go on a ring; a key belongs to the next node clockwise; virtual nodes even the load.`],
  ['sysdesign', 'Fan-out on write vs on read?', `Write: precompute each reader's feed when someone posts; fast reads, terrible for celebrities. Read: assemble on request; no amplification, slow reads. Hybrid: write for most, read for celebrity accounts.`],
  ['sysdesign', 'At-least-once vs exactly-once delivery?', `At-least-once: retry until acked, so duplicates happen; make consumers idempotent (dedupe by id). Exactly-once end to end is at-least-once + idempotency (or transactional processing like Kafka + Flink checkpoints).`],
  ['sysdesign', 'How do you rate limit across many servers?', `Token bucket per client in Redis, refill-and-take in one Lua script for atomicity; limiter at the API gateway; fail open if Redis is down (except security-sensitive endpoints).`],
  ['sysdesign', 'Back-of-envelope: 1B requests/day is how many per second?', `~12k/s average (1 day ≈ 100k s). Plan peaks at 2-10× that.`],
  ['sysdesign', 'Why 302 rather than 301 for a URL shortener?', `301 is cached permanently by browsers, so later clicks never reach you: no analytics, no expiry, no edits. 302 makes every click come back.`],
  ['sysdesign', 'What are the levels of the interview signal at senior vs mid?', `Mid: complete, working high-level design with some deep-dive answers. Senior: drives the deep dives themselves, names trade-offs and failure modes unprompted, quantifies, and knows where it breaks first.`],
);
