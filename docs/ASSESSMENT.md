# Noma Atlas: technical and product feasibility assessment

Date: 23 December 2026  
Status: for review. No application code until this document is accepted.  
Prices and limits below were read from vendor pages and live APIs on this date. Recheck them before launch.

## 1. Product analysis

Noma Atlas is a travel planner whose main surface is a 3D globe. A person describes a trip in ordinary language. The app returns a day-by-day itinerary, places those stops on the map, and draws the routes between them. Saved trips come back later as the same map, not as a separate list.

The useful difference from a chatbot is the handoff. The model proposes place names and a schedule. Server tools turn those names into coordinates, distances, and durations. The globe then shows the result. Google Travel and Wanderlog already plan trips. They start from search boxes, lists, and booking inventory. Noma Atlas starts from the map, and the itinerary is something you can see and edit on that map.

What this portfolio piece can show:

- A globe that moves from world view to a city with buildings and terrain.
- Natural-language planning that produces validated JSON, not a paragraph.
- Map markers and routes that stay in sync with the itinerary list.
- Conversational edits such as "replace expensive activities with cheaper alternatives."
- Accounts and saved trips.

What it should not try to be in the MVP: a booking engine, a social network, or a full travel journal. Those are listed as out of scope in the brief, and they would pull the work away from the map and the planner.

The hard product risk is trust. If the model invents a restaurant, a fare, or a travel time, the demo fails in front of anyone who knows the city. The architecture below treats model output as a draft of names and intent. Geography comes from map services.

## 2. Technology comparison

### 2.1 Maps

| Option | Globe | 3D buildings and terrain | Camera moves | Cost at portfolio traffic | License and lock-in |
| --- | --- | --- | --- | --- | --- |
| Mapbox GL JS v3.37.1 | Yes, `projection: 'globe'` | Yes, Standard style includes extruded buildings, landmarks, trees, and terrain | `flyTo` and custom camera paths | 50,000 map loads per month free, then $5 per 1,000. A load is one `Map` init, with a 12-hour session cap. | Proprietary SDK. Needs a Mapbox token. |
| MapLibre GL JS v6.23.1 | Yes | Fill-extrusion buildings and terrain are supported. Visual finish depends on the tile style you supply. | Same camera API family as Mapbox | Library is free. OpenFreeMap tiles have no published view limit and allow commercial use, with attribution and no SLA. MapTiler free plan: 5,000 sessions per month, non-commercial, logo required, service pauses at the quota. | BSD-style open source. Best exit path if Mapbox pricing changes. |
| Google Photorealistic 3D Tiles | Photoreal city mesh, not a styled globe product | Highest visual realism where coverage exists | Needs a 3D Tiles renderer | 1,000 root tileset requests per month free, then $6 per 1,000. Billing must be enabled. | Google terms. Official renderers named in the docs are CesiumJS and Cesium for Unreal. |
| CesiumJS | Yes, a full geospatial globe | Strong with 3D Tiles | Yes | Open source engine. Tile costs depend on the imagery source. | Heavier than this product needs if Mapbox or MapLibre already covers globe, buildings, and terrain. |
| Three.js | Only if we build the globe ourselves | We would also build buildings, labels, and picking | We would build camera transitions | No map bill, large engineering cost | Justified only if existing map engines cannot do the brief. They can. |

Recommendation: Mapbox GL JS with the Standard style and globe projection. It is the shortest path to the dark, immersive look in the brief, and 50,000 loads covers a portfolio demo. Keep the map module thin enough that MapLibre plus OpenFreeMap can replace it. Do not add Three.js or CesiumJS for the MVP.

Google 3D Tiles are the wrong default. They look impressive in a few cities, they pull in Cesium, and they need a billing account. They can be a later experiment.

MapTiler is a reasonable MapLibre tile host for a prototype. Its free plan is a poor host for a public demo: 5,000 sessions, a required logo, non-commercial terms, and a hard pause when the quota is gone.

### 2.2 Geographic services

The brief requires real coordinates, distances, and durations. The model must not be the source of those values.

| Need | Prefer | Why | Avoid as the app backend |
| --- | --- | --- | --- |
| Place search and geocoding | Photon (`photon.komoot.io`) behind our server, with a Postgres cache | Search-as-you-type is allowed. OSM data can be stored with attribution. No API key. | Public Nominatim. The usage policy caps use at 1 request per second, forbids autocomplete, and says the public API must not be wired in as a generic geocoder by generated apps. |
| Fallback geocoding | MapTiler Geocoding on the free plan, for development only | Results may be stored. Free plan is non-commercial and pauses at quota. | Mapbox Temporary Geocoding and Search Box, if we need to save the coordinates. Temporary Geocoding cannot be cached. Search Box results are temporary use only. Permanent Geocoding is $5 per 1,000 with no free tier, and it covers addresses rather than POI search. |
| Interactive search on a Mapbox map | Mapbox Search Box, display only | Good place search, 50,000 free `/forward` requests per month. Session search is only 500 free sessions per month. | Saving Search Box coordinates into `saved_trips`. That conflicts with the Search Box terms. |
| Points of interest | Wikidata Query Service v2, cached, plus places the user already opened | Landmark facts, coordinates, and Commons image links. Anonymous limit is about 240 requests per minute. | `overpass-api.de` as a live app backend. FOSSGIS says website and app use is strongly discouraged, and commercial use is against the policy in pretty much all cases. OpenTripMap free tier is 5,000 requests per day and non-commercial. |
| Routing | OpenRouteService at `api.heigit.org` | Free Standard plan: 2,000 directions per day, 40 per minute. Walking, cycling, and driving. Up to 50 waypoints. Commercial use is allowed. `api.openrouteservice.org` was deprecated in April 2026. | The public OSRM demo (`router.project-osrm.org`). About 1 request per second, no uptime guarantee, and the demo wiki restricts it to reasonable non-commercial use. Mapbox Directions is a fine paid-quality option (100,000 free requests per month) if we accept Mapbox routing terms for stored geometry. |
| Images | Wikimedia Commons, hotlinked, with author and license shown | Place-specific photos and machine-readable license metadata. | Unsplash as the primary source. Demo apps get 50 API requests per hour, photos must be hotlinked, and every photo needs photographer credit. Unsplash is a fallback for generic destination mood, not for a named landmark. |

Storage rule: a saved trip stores place names, the geocoder's identifiers, coordinates we are allowed to keep, and route geometry from the routing service. It does not store a model's guessed latitude.

### 2.3 AI providers

OpenRouter is the gateway. One key, one request shape, and model IDs in environment variables. Direct Gemini or Groq keys can be added later behind the same interface if a free tier is worth the extra client.

OpenRouter lists `expiration_date: 2027-01-07` on `z-ai/glm-5.3:free` and `~z-ai/glm-latest:free`. The model pages say the free variants retire on 7 January 2027, and that paid Z.ai endpoints remain available. Those free IDs are out as defaults. Paid GLM is still usable, but `z-ai/glm-5.3-flash` is $0.075 / $0.25 per million tokens, and `z-ai/glm-5.3` is about $0.077 / $1.55.

Free models on 23 December 2026 that list tool calling:

| Model | Context | Structured outputs | Expiration | Role |
| --- | --- | --- | --- | --- |
| `particle-ai/particle-1:free` | 1,048,576 | Yes | None listed | Default candidate. OpenRouter reported 98.56% availability over the previous 3 days. |
| `prime-intellect/intellect-4:free` | 1,048,576 | Yes | None listed | Free alternate. Released 19 December 2026. End-to-end latency on that page is uneven. |
| `nvidia/nemotron-3.5-super-vl:free` | 1,000,000 | Yes | None listed | Free alternate. Availability over the previous 3 days was 84.30%. |
| `google/gemma-4-31b-it:free` | 262,144 | No (`response_format` only) | None listed | Free alternate, weaker schema guarantee |
| `liquid/lfm-3-1.7b:free` | 262,144 | Yes | None listed | Too small for itinerary planning. Skip. |
| `openrouter/free` | 200,000 | Yes | None listed | Random free router. Quality changes per request. Skip as the default. |
| `z-ai/glm-5.3:free` | 1,048,576 | Yes | 7 January 2027 | Do not use. |

Paid models that list tool calling and structured outputs:

| Model | Price per 1M tokens | Context | Role |
| --- | --- | --- | --- |
| `deepseek/deepseek-v4.1-flash-1214` | $0.019 in / $0.13 out | 1,048,576 | Paid fallback. Pin this dated ID. |
| `deepseek/deepseek-v4.1-flash` | $0.13 in / $0.59 out | 1,048,576 | Undated alias. Do not use it as the cheap fallback. |
| `qwen/qwen4-35b-a3b` | $0.02 in / $0.15 out | 1,048,576 | Second cheap paid option |
| `google/gemini-2.5-flash-lite` | $0.10 in / $0.40 out | 1,048,576 | Demo-quality switch |
| `anthropic/claude-haiku-5.5` | $0.10 in / $0.50 out | 1,000,000 | Demo-quality switch |
| `google/gemini-3.1-flash-lite` | $0.25 in / $1.50 out | 1,048,576 | Higher quality, higher cost |

The planning note that quoted DeepSeek at $0.019 / $0.13 matches the dated `1214` snapshot, not the undated alias. The app should pin dated IDs.

| Criterion | OpenRouter | Gemini API direct | Groq | Cloudflare Workers AI | Ollama |
| --- | --- | --- | --- | --- | --- |
| Free tier | `:free` models. 50 requests per day, or 1,000 per day after at least $10 of credits. | Flash-Lite is the usable free tier. Third-party checks in December 2026 report about 10 to 15 RPM and 500 requests per day for Flash-Lite, and about 5 RPM and 20 requests per day for Flash. Google now tells you to read limits in AI Studio. Free-tier prompts may be used to improve Google products. | Free plan docs list 10 RPM, 100 requests per day, 8,000 tokens per minute, and 200,000 tokens per day for models such as `openai/gpt-oss-120b`. | 10,000 Neurons per day. Stronger models such as GLM 5.3 and DeepSeek V4 need Workers Paid or prepaid credits. | Free, local. |
| Paid price | Provider list price. Card purchases add 5.5%, minimum $0.80. A $10 top-up costs $10.80 by card. | Flash-Lite paid prices match the OpenRouter rows above. | Paid Developer plan raises limits sharply. | $0.011 per 1,000 Neurons above the daily free amount, on Workers Paid. | Hardware and electricity. |
| Structured output | Yes, on models that advertise it. Enforcement still varies by provider, so the server validates with Zod. | Yes | Yes on supported models | Varies by model | Depends on the local model |
| Tool calling | Yes on the candidates above | Yes | Yes | Yes on many models | Depends on the local model |
| Latency | Depends on the routed provider. Free endpoints can queue. | Usually steady on paid tier. Free Flash has been reported as slow under load. | Fast when the daily cap is not exhausted. | Fine for small models. | Depends on the machine. A laptop 7B to 14B model is usable for experiments and weaker at strict itinerary JSON. |
| Fit for this demo | Best single integration. Free models for daily development, paid fallback when a free model returns 429. | Good quality, tighter free daily cap, and a second SDK. | Daily cap is too small for tool-calling itineraries. One plan can take several model calls. | Neuron accounting is harder to budget, and the models we want are paid-only. | Useful offline. Not the demo default. |

Recommendation: OpenRouter only, for the MVP.

- `AI_MODEL_PRIMARY=particle-ai/particle-1:free`
- `AI_MODEL_FALLBACK=deepseek/deepseek-v4.1-flash-1214`
- Optional demo switch: `google/gemini-2.5-flash-lite` or `anthropic/claude-haiku-5.5`
- Do not pin `z-ai/glm-5.3:free`. It retires on 7 January 2027.

Use OpenRouter `models` fallback so a free-model 429 can move to the paid model. A fallback from a `:free` model to a paid model is billed. Keep a free-only mode for experiments by listing only `:free` IDs.

Buy $10 of credit before serious development. That purchase is what raises the free-model cap from 50 to 1,000 requests per day. Fifty requests per day is too small once each itinerary uses several tool calls.

Turn off training on free and paid models in OpenRouter privacy settings. DeepSeek is listed as a provider that may train on prompts. If that matters for the demo, set the fallback to `qwen/qwen4-35b-a3b` or a Gemini Flash-Lite ID instead.

Ollama stays optional. Point the same OpenAI-compatible client at `localhost` when you want offline prompt work. Do not make local inference a dependency of the hosted demo.

The final default model should be confirmed by `scripts/eval-models.ts`. That script is in the repo. A live run needs `OPENROUTER_API_KEY`. This environment did not have a key, so the table above is a capability and price screen, not a measured quality ranking. Run `npm run eval` after adding a key, before locking the model IDs.

### 2.4 Backend and infrastructure

| Choice | Decision | Reason |
| --- | --- | --- |
| Next.js full stack | Yes | One TypeScript codebase. Route handlers keep provider keys on the server. Matches the stack choice already made for this project. |
| Separate Laravel or Node API | No | A second service adds deploy and auth work the MVP does not need. |
| Postgres | Yes, Neon free for the hosted demo, Docker Postgres locally | Users, sessions, saved trips, geocode cache, route cache. Neon free: 1 GB per project, 100 CU-hours per month, scales to zero after 5 minutes. |
| PostGIS | Later | City search and saved pins do not need spatial SQL on day one. Add it when we query "places within this map bounds" in the database. |
| Redis | No for MVP | Cache geocodes and routes in Postgres. Next.js can cache read-only destination pages. |
| Object storage | No for MVP | Photo upload belongs to the journal module, which is out of scope. |
| Auth | Better Auth | New Next.js apps are steered to Better Auth. Auth.js is in maintenance. Sessions live in our Postgres. |
| Hosting | Vercel Hobby | Free. Function duration max is 300 seconds, enough for a streamed plan if we keep tool loops short. |

## 3. AI cost analysis

These figures are estimates for planning. They are not measurements. A live eval will replace the token counts.

Assumed tokens for one new itinerary, including tool calls:

- Input: 12,000 tokens
- Output: 2,500 tokens

Assumed tokens for one conversational edit:

- Input: 8,000 tokens
- Output: 1,200 tokens

| Model | One itinerary | One edit | 200 itineraries | 200 edits |
| --- | --- | --- | --- | --- |
| `particle-ai/particle-1:free` | $0 | $0 | $0 | $0 |
| `deepseek/deepseek-v4.1-flash-1214` | $0.00055 | $0.00031 | $0.11 | $0.06 |
| `qwen/qwen4-35b-a3b` | $0.00062 | $0.00034 | $0.12 | $0.07 |
| `google/gemini-2.5-flash-lite` | $0.0022 | $0.0013 | $0.44 | $0.26 |
| `anthropic/claude-haiku-5.5` | $0.0025 | $0.0014 | $0.49 | $0.28 |
| `google/gemini-3.1-flash-lite` | $0.0068 | $0.0038 | $1.35 | $0.76 |

Formula: `(input_tokens * input_price + output_tokens * output_price) / 1,000,000`.

Development budget:

- One-time OpenRouter credit: $10, plus $0.80 card fee, so $10.80 charged for $10 of credit.
- Day-to-day itinerary generation on the free model: $0, inside 1,000 requests per day.
- Paid fallback during development: well under $1 if most traffic stays on the free model.
- Mapbox, Neon, Vercel, OpenRouteService, Photon, Wikidata, Commons: $0 at portfolio traffic, inside the free tiers cited above.

Low-traffic month after launch, for example 300 itineraries and 300 edits, all on the dated DeepSeek fallback because free models were rate-limited: about $0.26 of inference. The same month on Gemini 2.5 Flash-Lite is about $1.05. The $10 credit covers either case.

Request budget matters more than token price. A new itinerary may take 4 to 8 model requests if the model geocodes several places. At 50 free requests per day, that is roughly 6 to 12 itineraries. At 1,000 requests per day, it is roughly 125 to 250 itineraries. That is why the $10 purchase is part of the plan.

## 4. Recommended architecture

```mermaid
flowchart LR
  Browser[GlobeAndPanels] --> PlanRoute["POST /api/plan"]
  PlanRoute --> Orchestrator[TripOrchestrator]
  Orchestrator --> OpenRouter
  OpenRouter --> PrimaryModel["particle-1:free"]
  OpenRouter --> FallbackModel["deepseek-v4.1-flash-1214"]
  Orchestrator --> GeoTools[GeoTools]
  GeoTools --> Photon
  GeoTools --> Wikidata
  GeoTools --> OpenRouteService
  GeoTools --> Commons
  Orchestrator --> Schema[ZodItinerary]
  Schema --> Postgres[(Postgres)]
  Browser --> MapboxGL[MapboxGL]
```

Responsibilities:

- `app/`: globe, search, destination panel, itinerary panel, auth pages. No provider secrets.
- `app/api/`: plan, geocode, route, trips. Session checks happen here.
- `lib/ai/`: model client, prompts, tool loop, Zod validation, retry when JSON fails.
- `lib/geo/`: Photon, Wikidata, OpenRouteService, Commons. Cache reads and writes.
- `lib/db/`: Drizzle schema for users, sessions, trips, geocode cache, route cache.

Itinerary contract, already sketched in `scripts/itinerary-schema.ts`:

- The model returns title, summary, USD budget, destinations, and days.
- Each place has a name, and optionally a city and country.
- Coordinates are rejected if the model includes them.
- The server geocodes every place. A place that does not resolve is sent back to the model once. If it still fails, the activity is dropped and the user is told.

Tools:

- `geocodePlace`: name to a cached Photon result.
- `searchLandmarks`: Wikidata lookup for a city, cached.
- `getRoute`: OpenRouteService geometry, distance, and duration for an ordered list of stops.
- `estimateBudget`: sums the model's activity cost guesses and labels the total as an estimate. The model does not invent route distance.

Conversation memory: store the current itinerary JSON and the last few user and assistant turns. Do not resend the whole chat. The itinerary is the state. An edit request includes that JSON and the new instruction.

One orchestrator is enough. A second agent for "research" or "critic" would add calls, cost, and failure modes without a measured gain at this scope.

Streaming: stream status events to the panel ("Resolving places", "Drawing day 2") and send the validated itinerary at the end. The globe should not wait on a single silent request.

## 5. MVP breakdown

Build in this order. Each step leaves something visible.

1. Globe and search. Mapbox globe, dark Standard style, country and city search, fly-to. No AI yet.
2. Destination view. Pitch the camera, show 3D buildings where the style has them, open a place panel with a Commons image and attribution.
3. Structured trip generation. `/api/plan`, tool loop, Zod validation, itinerary panel. Map stays the center of the screen.
4. Route drawing. Day-colored lines and markers from OpenRouteService. Selecting a marker highlights the itinerary row, and the reverse.
5. Conversational edits. The current itinerary is the context. Re-geocode and re-route only the stops that changed.
6. Auth and saved trips. Better Auth, save, reopen, and show saved places on the globe.

Visited-place styling and the travel journal stay out of this list.

## 6. Risk assessment

| Risk | What happens | Mitigation |
| --- | --- | --- |
| Free-model rate limits | 50 requests per day before credit, 1,000 after. A tool loop burns several requests per itinerary. | Buy $10 of credit. Fall back to the dated DeepSeek snapshot. Show a clear error when both fail. |
| Free-model quality drift | A free endpoint can change model or provider without a code change. | Pin IDs. Re-run the eval script when output quality drops. Keep the paid fallback one env var away. |
| Free-model retirement | OpenRouter can retire a free variant. `z-ai/glm-5.3:free` and `~z-ai/glm-latest:free` expire on 7 January 2027. Paid Z.ai models stay. | Read `expiration_date` from `/api/v1/models` before pinning a free ID. Keep the model ID in env vars. |
| Provider training and retention | Some providers may retain or train on prompts. DeepSeek is listed that way. | Disable training in OpenRouter privacy settings. Switch the fallback model if needed. Do not send secrets or precise home addresses in prompts. |
| Invalid JSON | A model that only supports `response_format` can still break the schema. | Prefer models with structured outputs. Always parse with Zod. One repair retry, then fail visibly. |
| Invented places | The model names a venue that does not exist, or picks the wrong city with the same name. | Geocode every place. Pass city and country into the geocoder. Reject unresolved stops. |
| Model-invented travel times | Distances look precise and are wrong. | Only OpenRouteService fills distance and duration. |
| Nominatim or public Overpass in generated code | Autocomplete or POI scraping gets the app blocked. | Do not use those public endpoints as backends. Photon for search, Wikidata for landmarks. |
| OSRM demo server | No SLA, 1 request per second, demo-use limits. | OpenRouteService, with cached routes. |
| Mapbox bill shock | Each page load that creates a map counts. Search Box sessions are only 500 free per month. Temporary geocodes cannot be stored. | One map instance per page. Prefer request-based search or Photon. Store only coordinates we are allowed to keep. Set a Mapbox usage alert. |
| Photon or OpenFreeMap outage | Both are best-effort public services. | Cache aggressively. Keep MapTiler or Mapbox as a configured fallback for geocoding. |
| Wikimedia image licenses | A photo can require author, license, and a link. | Read Commons metadata and render the credit. Skip files we cannot attribute. |
| Vercel Hobby limits | 300 second function cap, 4 CPU-hours per month. | Stream the plan. Keep tool loops bounded. Move off Hobby only if the demo is actually used. |
| Neon scale to zero | First query after idle is slower. | Acceptable for a portfolio demo. |
| Scope | Globe polish, AI, routing, and auth can each expand without limit. | Follow the milestone order. Journal, booking, and multi-agent stay out. |

## 7. Development roadmap

Solo full-stack pace, part of each week on visual polish.

| Week | Outcome |
| --- | --- |
| 1 | Next.js app, Mapbox globe, search, fly-to, dark layout. |
| 2 | Destination camera, 3D buildings, place panel, Commons images. |
| 3 | OpenRouter tool loop, Zod itinerary, geocode validation, itinerary panel. |
| 4 | Day routes on the map, marker and list selection sync. |
| 5 | Conversational edits, loading and error states, rate-limit handling. |
| 6 | Better Auth, saved trips, saved places on the globe. |
| 7 | Demo script, caching, mobile layout, deploy, fix the failures a stranger would hit. |

Seven weeks is enough for a polished MVP if the map work in weeks 1 and 2 is allowed to take the time it needs. Compressing the globe to start the chatbot earlier would miss the point of the product.

## Decisions to confirm

1. Mapbox GL JS for the MVP, with MapLibre kept as the exit path.
2. OpenRouter with `particle-ai/particle-1:free` and paid fallback `deepseek/deepseek-v4.1-flash-1214`, after a live eval. Do not use `z-ai/glm-5.3:free`.
3. Photon, Wikidata, OpenRouteService, and Wikimedia Commons for geography and images.
4. Next.js, Postgres, Better Auth. No Redis, no PostGIS, no separate API server for the MVP.
5. Add `OPENROUTER_API_KEY`, buy the $10 credit, and run `npm run eval` before scaffolding.

## Sources

- Mapbox pricing: https://www.mapbox.com/pricing
- Mapbox GL JS loads: https://docs.mapbox.com/mapbox-gl-js/guides/pricing/
- Mapbox Standard style: https://docs.mapbox.com/map-styles/guides/standard-styles/
- Mapbox Search Box storage limit: https://docs.mapbox.com/api/search/search-box/
- MapLibre globe and buildings examples: https://maplibre.org/maplibre-gl-js/docs/examples/
- MapTiler pricing and terms: https://www.maptiler.com/cloud/pricing/ and https://www.maptiler.com/terms/cloud/
- OpenFreeMap: https://openfreemap.org/
- Google 3D Tiles pricing: https://developers.google.com/maps/billing-and-pricing/pricing
- Nominatim policy: https://operations.osmfoundation.org/policies/nominatim/
- Photon: https://photon.komoot.io/
- Overpass public instance policy: https://wiki.openstreetmap.org/wiki/Overpass_API
- OpenRouteService plans: https://account.heigit.org/info/plans
- OSRM demo policy: https://map.project-osrm.org/about.html
- OpenTripMap pricing: https://dev.opentripmap.org/price
- Unsplash API limits: https://unsplash.com/documentation
- Wikidata Query Service: https://www.wikidata.org/wiki/Wikidata:SPARQL_query_service/API
- OpenRouter models API: https://openrouter.ai/api/v1/models
- GLM 5.3 free retirement: https://openrouter.ai/z-ai/glm-5.3:free
- Particle-1 free: https://openrouter.ai/particle-ai/particle-1:free
- INTELLECT-4 free: https://openrouter.ai/prime-intellect/intellect-4:free
- Nemotron 3.5 Super VL free: https://openrouter.ai/nvidia/nemotron-3.5-super-vl:free
- OpenRouter free limits and fees: https://openrouter.ai/docs/faq and https://openrouter.ai/pricing
- OpenRouter free fallback billing: https://openrouter.ai/docs/guides/routing/model-variants/free
- OpenRouter provider logging: https://openrouter.ai/docs/guides/privacy/provider-logging
- Gemini pricing: https://aistudio.google.com/docs/pricing
- Groq rate limits: https://console.groq.com/docs/rate-limits
- Cloudflare Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Neon free plan: https://neon.com/docs/introduction/plans
- Vercel Hobby limits: https://vercel.com/docs/plans/hobby
- Better Auth on Auth.js: https://better-auth.com/blog/authjs-joins-better-auth
