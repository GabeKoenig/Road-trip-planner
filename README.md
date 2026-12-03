# Wayfarer Road Trip Planner

Wayfarer is a browser-based road trip planning MVP. It brings route planning, ordered stops, estimated fuel use, a trip timeline, a basic budget, packing checklist, and local trip saving into one responsive page.

## Run locally

The app is plain HTML, CSS, and JavaScript. No build step or package install is required. From the repository root, run:

```sh
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Stop the server with Ctrl+C.

The sample San Francisco–Los Angeles plan loads immediately so the layout and estimates can be explored without entering data. Use **Calculate route** to request updated directions for the displayed locations.

## Data providers and limitations

- **Map tiles:** OpenStreetMap tile service, with attribution displayed on the map.
- **Geocoding:** Nominatim public search service. Requests are serialized with at least one second between searches. The service is community-run and has usage limits; do not use this app for bulk or production geocoding.
- **Driving directions:** the OSRM public demo server. It is an unauthenticated demo service without a production availability guarantee. Fastest driving directions are used. Shortest, toll-avoidance, and highway-avoidance options are shown as unavailable.
- **Nearby places:** OpenStreetMap data through the public Kumi Overpass API instance. The app searches a sampled corridor around the planned route for gas stations, fast food, restaurants/cafes, hotels, rest areas, or attractions. A name/brand filter can narrow the returned results; OSM names and brand tags may be incomplete, and results are not exhaustive or ranked.
- **Place detours:** selecting a map pin or result requests an OSRM demo route from the nearest point on the planned route, to the place, and back to that route point. The displayed extra distance and time cover this round trip only and are estimates, not navigation instructions.
- No API keys are required or stored. The app does not request geolocation or send trips to an application backend.
- Place searches send sampled route coordinates and the selected category to Overpass; detour requests send route and place coordinates to OSRM. These public community services can be slow, rate-limited, or unavailable. Search again later if a request fails; no detour is shown unless routing returns one.
- Public service availability, terms, and rate limits may change. The demo endpoints are for preview use, not a production deployment.

If geocoding or routing is unavailable, the app keeps the current plan and allows a manual route distance and driving-time estimate. Manual values are labeled as estimates. Map tiles require a network connection; a schematic route is shown if the map library cannot load. Trips are saved in this browser's local storage. Export a JSON copy for a portable backup.

## MVP interactions

- Edit origin and destination, then calculate a route.
- Add, reorder, edit, and remove stops.
- Enter stop durations in minutes or hours; values are kept as minutes in trip data.
- Search route-side places by category, name, or brand, inspect map pins, and estimate round-trip detours before adding a place as a stop.
- Edit vehicle, reserve, fuel price, driving interval, budget, and units.
- See fuel-range guidance, trip timing, and per-person cost recalculate as you work.
- Save, reopen, delete, export, and import trip plans in this browser.
- Print the itinerary with the browser's print command.

Route estimates are for planning only. Verify routes and driving conditions with a navigation service before travel.
