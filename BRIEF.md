# Noma Atlas — Product & Technical Exploration Brief

## 1. Product Overview

**Product Name:** Noma Atlas  
**Tagline:** Explore. Discover. Go.

Noma Atlas is an AI-powered travel exploration and trip-planning platform that combines an interactive 3D world map with an intelligent travel assistant.

The goal is to create a visually immersive experience where users can explore the world, discover destinations, and generate personalized travel itineraries through natural language interactions.

Think of a combination of:
- Google Earth for immersive world exploration.
- An AI travel assistant for personalized trip planning.
- A modern travel journal for saving destinations and experiences.

This is an independent portfolio project intended to demonstrate strong full-stack engineering, modern frontend development, geospatial visualization, and practical AI engineering.

## 2. Product Vision

The central experience revolves around an interactive 3D globe.

Users should be able to:
1. Explore the world through a 3D interactive globe.
2. Zoom into countries and cities.
3. Discover interesting destinations and landmarks.
4. Ask AI to recommend destinations based on their interests.
5. Generate personalized travel itineraries.
6. Visualize travel routes directly on the map.
7. Save trips and destinations for future reference.

AI should be deeply integrated into the product experience, not just implemented as a chatbot widget.

For example:

User:
"Find me beautiful destinations in Japan for a 5-day trip with a budget of $700. I love architecture, technology, and unique experiences."

Noma Atlas should:
- Understand the user's preferences and budget.
- Identify suitable destinations.
- Retrieve relevant geographic and destination information.
- Generate a structured itinerary.
- Calculate or estimate travel routes.
- Display destinations and routes on the interactive map.
- Allow users to modify the itinerary conversationally.

## 3. Core Product Modules

### A. World Explorer

The main landing experience.

Features:
- Interactive 3D globe.
- Rotate, zoom, and pan interactions.
- Search for countries and cities.
- Clickable destination markers.
- Smooth camera transitions when selecting destinations.
- Highlight popular destinations.
- Visually distinguish visited, saved, and recommended destinations.

The globe should feel immersive, modern, and responsive.

### B. Destination Explorer

When users select a destination, the camera should smoothly transition from the global globe view into a closer city-level experience.

Features:
- 3D buildings where geographic data is available.
- Terrain visualization.
- Points of interest.
- Popular attractions and landmarks.
- Destination information.
- Interactive location markers.
- Location details and images.

The experience should make users feel like they are exploring a destination rather than simply looking at a map.

### C. AI Travel Planner

The primary AI-powered feature.

Users should be able to describe their travel plans using natural language.

Example:
- "Plan a 5-day trip to Tokyo."
- "Find affordable destinations in Europe."
- "I want a relaxing trip with beautiful nature."
- "Create a 3-day itinerary around Switzerland."
- "Replace expensive activities with cheaper alternatives."

Features:
- Natural language trip creation.
- Personalized destination recommendations.
- Daily itinerary generation.
- Budget estimation.
- Activity recommendations.
- Travel duration estimation.
- Conversational itinerary modifications.

AI-generated itineraries must use structured data rather than unvalidated free-form text.

### D. Interactive Route Visualization

Every generated itinerary should be connected to the map.

Features:
- Display daily destinations as map markers.
- Draw routes connecting destinations.
- Differentiate routes by day.
- Show estimated travel distance and duration.
- Allow users to select individual destinations.
- Highlight the corresponding itinerary item when selecting a map marker.

Route calculations should rely on geographic or routing services rather than asking an LLM to invent distances and travel durations.

### E. Travel Journal (Future Module)

Allow users to:
- Save favorite destinations.
- Track visited countries.
- Save travel itineraries.
- Upload travel photos.
- Create a personal travel history.
- Visualize visited destinations on the globe.

This module is not required for the initial MVP.

## 4. AI Architecture Exploration

AI is one of the most important components of this project.

However, API costs must be kept as low as possible during development.

Evaluate the following options:

**Cloud LLM providers**
- Google Gemini API.
- Groq.
- OpenRouter.
- Cloudflare Workers AI.
- Other relevant providers with free tiers or affordable inference.

**Local LLM**
- Ollama.
- Qwen models.
- Llama models.
- Other suitable open-weight models.

**Hybrid architecture**
- Local LLM for development and lightweight tasks.
- Free cloud APIs for more demanding tasks.
- Ability to switch providers without changing application business logic.

Evaluate each option based on:
- Free-tier availability.
- API pricing.
- Rate limits.
- Context window.
- Structured output support.
- Tool/function calling.
- Reasoning quality.
- Latency.
- Model reliability.

Do not assume that the most popular provider is automatically the best option.

### AI capabilities

Explore the implementation of:
- Structured output generation.
- Function calling and tool execution.
- Context management.
- Conversation memory.
- Retrieval-augmented generation where appropriate.
- Multi-step AI workflows.
- AI-assisted itinerary optimization.

Avoid unnecessary multi-agent complexity. Start with a reliable orchestration architecture and introduce multiple agents only when they provide measurable value.

## 5. Geospatial and Mapping Technology Exploration

Evaluate these options:

- Mapbox GL JS.
- MapLibre GL JS.
- Google Maps Platform.
- OpenStreetMap ecosystem.
- CesiumJS, if relevant.
- Three.js, if custom 3D visualization is justified.

Compare them based on:
- 3D globe support.
- 3D city buildings.
- Terrain visualization.
- Camera transitions.
- Custom styling.
- Route visualization.
- Geographic data availability.
- API pricing and usage limits.
- Performance.
- Licensing and usage restrictions.

The preferred solution should provide a good balance between visual quality, developer experience, and low operating costs.

Do not introduce Three.js or CesiumJS unnecessarily if an existing map engine can satisfy the requirements.

## 6. Proposed Technical Stack (Not Final)

These are initial suggestions, not mandatory decisions.

Frontend:
- Next.js.
- React.
- TypeScript.
- Tailwind CSS.

Mapping:
- Mapbox GL JS or MapLibre GL JS.

Backend:
- Node.js or Laravel.
- REST API or another appropriate architecture.

Database:
- PostgreSQL.
- PostGIS if geographic queries require it.

AI:
- Provider abstraction layer.
- Gemini / Groq / OpenRouter / Ollama.

Infrastructure:
- Docker.
- Redis if caching or background jobs require it.
- S3-compatible object storage.

Evaluate whether each technology is justified for the actual product scope.

Prefer simple architecture over unnecessary infrastructure.

## 7. Design Direction

The application should feel like a premium modern travel product.

Visual direction:
- Dark-first interface.
- Minimalist and clean.
- Immersive 3D globe.
- Smooth camera transitions.
- Subtle animations.
- Floating search and AI interaction panels.
- Beautiful destination imagery.
- Clear information hierarchy.

Avoid:
- Generic SaaS dashboard layouts.
- Excessive cards and containers.
- Overly complicated interfaces.
- Excessive gradients and decorative effects.
- A conventional chatbot interface dominating the screen.

The map should remain the visual centerpiece.

## 8. MVP Scope

Focus on delivering a polished, working experience rather than implementing every possible feature.

Initial MVP:

1. Interactive 3D globe.
2. Country and city search.
3. Destination exploration.
4. 3D buildings where supported.
5. AI-powered trip generation.
6. Structured daily itineraries.
7. Interactive route visualization.
8. Conversational itinerary modifications.
9. Basic user authentication.
10. Saved trips.

Out of scope for the initial MVP:
- Flight booking.
- Hotel booking.
- Payment processing.
- Real-time flight availability.
- Complex social features.
- Full travel journal functionality.

## 9. Important Engineering Principles

- Strong TypeScript typing.
- Clear separation of frontend, backend, AI, and geospatial logic.
- Avoid unnecessary abstractions.
- Keep AI providers interchangeable.
- Validate AI-generated structured outputs.
- Never rely on LLM-generated coordinates as authoritative geographic data.
- Use actual geographic APIs for places, coordinates, and routing.
- Handle API errors and rate limits.
- Cache reusable geographic and destination data.
- Keep API keys on the server.
- Never expose provider secrets in frontend code.
- Optimize map rendering and avoid unnecessary API requests.

## 10. Your Assignment

Before writing any implementation code, conduct a technical and product feasibility assessment.

Deliver the following:

1. **Product Analysis:** Identify the core value proposition and potential differentiators.
2. **Technology Comparison:** Compare relevant mapping, AI, backend, and infrastructure options.
3. **AI Cost Analysis:** Estimate development and low-traffic operating costs, prioritizing free tiers and local inference.
4. **Recommended Architecture:** Propose a practical architecture with clear component responsibilities.
5. **MVP Breakdown:** Divide implementation into milestones and prioritize dependencies.
6. **Risk Assessment:** Identify technical challenges, API limitations, and potential cost traps.
7. **Development Roadmap:** Propose a realistic implementation plan for a solo full-stack developer.

Be critical. Challenge assumptions when necessary.

Do not blindly accept the proposed technology stack. Recommend alternatives if they are more appropriate.

Do not start implementing the application until the technical assessment and architecture have been reviewed.

The ultimate goal is to build a visually impressive, genuinely useful, AI-native travel exploration product that demonstrates strong engineering capabilities in a real-world portfolio.