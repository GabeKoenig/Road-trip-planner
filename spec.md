# Road Trip Planner

## 1. Purpose

The Road Trip Planner is a browser-based application that helps users plan a road trip and keep route, stop, fuel, schedule, budget, and packing information in one place.

The MVP must be useful without any account, backend, or live travel-data integration. External route, weather, and road-condition services may enhance the plan, but missing external data must never prevent the user from saving or reviewing a trip.

The application must make estimates visible, explain assumptions, and avoid presenting estimated or unavailable information as confirmed.

## 2. Users

The application is for:

- Individuals planning road trips.
- Families and groups planning trips together.
- Drivers estimating fuel and travel costs.
- Users organizing stops, breaks, and overnight stays.
- Users who do not have advanced mapping, fuel-calculation, or travel-planning knowledge.

All required workflows must be usable without a third-party account.

## 3. MVP Scope

The MVP includes:

1. Trip setup with origin, destination, departure date/time, and route preference.
2. Map-based route display and route selection.
3. Ordered intermediate stops.
4. Vehicle and fuel estimates.
5. Break/fatigue interval warnings.
6. Chronological timeline with driving and stop durations.
7. Trip budget with traveler count.
8. Packing checklist.
9. Browser-based save, reopen, delete, print, and JSON export.
10. Responsive and keyboard-accessible interfaces.
11. Route-side place search with map pins and selectable round-trip detour estimates.

The MVP must provide manual fallback behavior when route or geocoding data is unavailable.

### 3.1 Defer Until the MVP Is Stable

The following features are not required for the first complete release:

- Live or aggregated gas prices.
- Traffic, construction, closure, and hazard integrations.
- Weather forecasts and warnings.
- Curated or ranked hotel, restaurant, and attraction recommendations.
- Saved vehicle profiles and trip templates.
- Trip sharing or accounts.
- Trip progress tracking.
- Route optimization.
- Group expense splitting.
- Hotel or reservation booking.
- Hotel, restaurant, or attraction recommendations.
- Turn-by-turn navigation.
- Continuous location tracking.
- Police-location or law-enforcement evasion features.

These features may be added only after the team records an API, cost, privacy, validation, and fallback plan.

## 4. Units and Defaults

The application uses the following defaults:

- Distance: miles.
- Fuel volume: US gallons.
- Fuel economy: miles per gallon.
- Currency: US dollars.
- Speed: miles per hour.
- Departure and stop timestamps: the timezone of the relevant location.

The user must be able to choose kilometers/liters and an appropriate fuel economy unit in the MVP settings. Currency may remain USD for the first release.

Default values must not silently affect a plan:

- Fuel reserve: 10% of tank capacity.
- Maximum driving interval: 2 hours.
- Traveler count: 1.
- Stop duration: 15 minutes.
- Route preference: fastest.
- Fuel price: required only if a fuel estimate is displayed; otherwise show "not estimated."

## 5. Inputs

### 5.1 Trip

- Origin location.
- Destination location.
- Departure date and time.
- Route preference.
- Ordered intermediate stops.
- Optional trip name.
- Optional notes.

Supported route preferences are:

- Fastest estimated route.
- Shortest distance.
- Avoid toll roads.
- Avoid controlled-access highways.

Only preferences supported by the selected routing provider may be offered. Unsupported preferences must be disabled or labeled as unavailable.

When geocoding returns multiple matches, the user must choose a match rather than silently selecting the first result. Same origin and destination is valid and must produce a zero-mile, zero-duration route if location coordinates match.

### 5.2 Vehicle and Fuel

- Exact U.S. vehicle selection by model year, make, model, and EPA engine/transmission option, for model years 2000 onward.
- EPA combined fuel economy in MPG or L/100 km, populated from the selected FuelEconomy.gov vehicle record. The selected vehicle record and EPA source are retained with the trip.
- Tank capacity in gallons or liters, entered or confirmed by the user because the EPA vehicle data service does not provide tank capacity.
- Current fuel level in gallons/liters or percent.
- Desired trip-planning reserve in gallons/liters or percent. This is a user-set buffer, not a claimed factory reserve; vehicles generally do not have a separate, standardized reserve tank or published reserve quantity.

The UI must clearly label the selected unit and distinguish EPA-provided values from user-entered values. It must reject a reserve greater than tank capacity or a current fuel level greater than tank capacity. If vehicle lookup is unavailable or has no matching EPA option, the user may enter fuel economy manually; the app must not claim that a manual tank capacity or reserve came from the selected vehicle.

The required MVP calculations are fuel-based road-trip estimates. Electric vehicle-specific calculations are out of scope.

### 5.3 Stops

Each stop contains:

- Stable unique ID.
- Display name.
- Street address or descriptive location.
- Latitude and longitude when geocoded.
- Stop type: rest, meal, fuel, overnight, sightseeing, attraction, or custom.
- Stop duration in minutes internally; the UI accepts either minutes or hours.
- Route waypoint status.
- Optional overnight status.
- Optional lodging cost.
- Optional notes.
- Arrival timestamp when the schedule is calculated.
- Departure timestamp when the schedule is calculated.

For MVP calculations, overnight stops are ordering points that add their stop duration. Multi-day scheduling is supported only until the user removes the overnight flag or the project scope is revised.

Stops may be:

- Added.
- Edited.
- Deleted.
- Reordered.
- Marked as a waypoint.
- Marked as overnight.

Reordering or editing a route-altering stop invalidates and recalculates route legs and the timeline.

#### Nearby Place Discovery

The user may search the route corridor for gas stations, fast-food places, restaurants/cafes, hotels, rest areas, or attractions. The user can set a search radius, choose one category at a time, and enter a business name to search across place types. If a Geoapify key is saved in this browser, Geoapify is tried first with the route polyline and selected search radius; the key is not included in trip saves or exports. If Geoapify is not configured, unavailable, or returns no in-corridor matches, the app tries OpenStreetMap Overpass services. Named searches with no Overpass matches then try Photon. Rest-area-only category searches use OpenStreetMap because Geoapify has no dedicated rest-area category. Results are filtered to matches within the specified corridor, shown in a list and as clickable map dots when the interactive map is available, and identify their distance along the route from the preceding planned fuel stop or from the origin if no preceding fuel stop exists. Search results are transient and are not saved as part of the trip until the user adds one as a stop.

Selecting a place requests a round-trip driving estimate from the nearest point on the planned route to the place and back to that route point. Show extra time and distance only when the routing provider returns a valid route. The user must explicitly add a selected place to the itinerary; adding it uses its returned coordinates and a suggested stop type/duration that the user can edit. Nearby-place results are approximate, depend on OpenStreetMap coverage, and do not represent curated recommendations or verified business availability.

### 5.4 Break Preference

- Maximum driving time before a break.
- Minimum stop duration used for break recommendations.

A rest stop exists only after the user adds it. The app may recommend a location or time, but it must not silently insert stops into the route.

### 5.5 Budget

- Number of travelers, from 1 to 100.
- Estimated fuel price per gallon/liter.
- Food expense total.
- Lodging expense total.
- Toll expense total.
- Miscellaneous expense total.

Each cost field is a non-negative decimal amount with a two-decimal display. Blank values are treated as zero only after the field is saved; invalid text is rejected and an inline error is shown.

Individual expenses are out of scope. Lodging is entered as the total for the trip. Fuel cost may be calculated automatically from estimated fuel consumed or may be entered manually if an estimate is unavailable.

## 6. Data Model

The application must use a versioned local data model. Conceptually:

```text
Trip
- id
- schemaVersion
- name
- origin Location
- destination Location
- departureTime
- unitPreferences
- routePreference
- vehicle Vehicle
- stop[] Stop
- selectedRoute Route
- budget Budget
- packingItems[] PackingItem
- updatedAt

Location
- id
- displayName
- address
- latitude
- longitude
- geocodeStatus

Route
- distance
- duration
- provider
- providerRouteId
- routePreference
- polyline
- leg[] RouteLeg
- dataStatus
- retrievedAt

RouteLeg
- fromLocationId
- toLocationId
- distance
- duration
- polyline

Vehicle
- name
- fuelEconomy
- selected EPA vehicle record (year, make, model, engine/transmission option, record ID, fuel type, source, retrieval time)
- tankCapacity
- currentFuel
- reserveFuel
- fuelUnit
- tank capacity and reserve are user-provided; reserve is a trip-planning buffer

Stop
- id
- location
- type
- durationMinutes
- isWaypoint
- isOvernight
- lodgingCost
- arrivalTime
- departureTime
- notes

Budget
- travelers
- fuelPrice
- fuelCost
- foodCost
- lodgingCost
- tollCost
- miscellaneousCost

PackingItem
- id
- name
- checked
- isCustom
```

This model is for implementation guidance, not a required database technology.

## 7. Calculations

### 7.1 Route

The route provider returns:

- Normalized origin and destination coordinates.
- Distance.
- Driving duration.
- Polyline or equivalent route geometry.
- One or more route alternatives if supported.

For an all-mile plan:

```text
Route distance = sum of route-leg distances
Route driving duration = sum of route-leg durations
Destination arrival = departure + route duration + stop durations
```

Route durations must use provider estimates. If no provider data is available and the user manually supplies a distance, the app must allow a duration estimate using the user-selected average speed. Otherwise, no duration or arrival time should be fabricated.

Departure and arrival timestamps must preserve timezone offsets and DST changes. Calculations must use elapsed time in UTC and format the result in the timezone applicable at that location.

### 7.2 Fuel

The app supports one unit system per trip:

```text
Full-tank range = tank capacity * fuel economy
Current fuel = tank level converted to gallons or liters
Reserve threshold = reserve gallons/liters
Usable fuel = max(current fuel - reserve threshold, 0)
Usable range = usable fuel * fuel economy
Fuel required = trip distance / fuel economy
Fuel needed to complete trip = max(fuel required - current fuel, 0)
Fuel cost = fuel required * fuel price
```

For mixed route legs:

```text
Starting fuel = current fuel
Fuel used on a leg = leg distance / fuel economy
Fuel remaining = starting fuel - fuel used
```

The app must recommend a fuel stop before projected fuel remaining reaches reserve. If exact station detour data is unavailable, it must not invent detour distance or a gas price.

The MVP recommendation may show all route points where the remaining distance to a stop would cause the reserve threshold to be reached. It must:

- Explain why the stop is recommended.
- State remaining range before and after the recommendation.
- Never count the cost of replacing fuel at an undetermined price.
- Label recommendation confidence as estimate.

### 7.3 Fuel Stop Planning

At each waypoint:

```text
Distance to next waypoint = sum of leg distances through that waypoint
Required fuel = distance to next waypoint / fuel economy
Stops may be required when current fuel - required fuel < reserve
```

Fueling events are a direct user action. The app must not assume a station is physically reachable or that fuel has been added unless the user marks or enters a refill amount.

### 7.4 Break and Fatigue

The app tracks continuous driving time using scheduled stops:

```text
Continuous driving = elapsed route duration since the previous rest or overnight stop
Break required = continuous driving > maximum driving interval
```

Only rest, meal, fuel, overnight, and custom stops longer than zero may count as breaks. The type and duration must be visible. The app must recommend a break at or before the interval is exceeded and identify the exact route interval that exceeds the limit.

### 7.5 Timeline

For a route with ordered locations:

```text
Arrival at location[0] = departureTime
Arrival at location[i] = departureTime
                       + sum(previous leg durations)
                       + sum(previous stop durations)
Departure at location[i] = arrival + stop duration
Total driving = sum(all route-leg durations)
Total stop time = sum(all stop durations)
Final arrival = final leg arrival
Total trip duration = final arrival - departure
```

Driving time is not a sum of wall-clock distances across DST boundaries. Route legs must be represented with duration and timezone-aware timestamps.

The itinerary must update when the route, stop order, stop duration, departure time, or route preference changes.

### 7.6 Budget

```text
Calculated fuel cost = fuel required * entered fuel price
Manual fuel cost = user-entered fuel cost
Total trip cost =
  selected fuel cost
  + food cost
  + lodging cost
  + toll cost
  + miscellaneous cost
Cost per traveler = total trip cost / traveler count
```

Display all totals with two decimal places and round currency totals only at presentation; calculation should retain at least two decimal places.

Fuel cost must be recalculated when route distance or fuel price changes. If a fuel price is unavailable, fuel cost must display "not estimated," not zero.

### 7.7 Nearby Place Detour

For a selected place, the routing provider estimates:

```text
Round-trip detour = nearest route point -> selected place -> same route point
Additional detour time = provider duration for that round trip
Additional detour distance = provider distance for that round trip
```

The values are estimates for the out-and-back detour only; they do not include the planned route travel time or the user's time at the stop. Do not display fabricated values when a route cannot be returned. Adding the place to the itinerary is an explicit user action and requires recalculating the main route.

## 8. Data Status and External Services

Each external-data field must include a status:

- `live`: returned from a provider for this plan.
- `estimated`: generated locally or provider-derived.
- `manual`: entered by the user.
- `cached`: previously returned data.
- `stale`: cached data older than the provider or app policy.
- `unavailable`: provider error or unsupported feature.

The UI must show provider name and retrieval time for external route data. Stale data must remain clearly labeled and must not update estimated arrival time silently.

The provider selection and configuration must be documented in README-level setup instructions:

- Basemap tiles use Esri's public World Street Map ArcGIS service, with its source attribution visible on the map. Tile availability depends on the provider and an internet connection.
- Routing/geocoding provider.
- API key handling.
- HTTPS requirement.
- Quotas and pricing assumptions.
- Timeout and retry behavior.
- Cached-data policy.
- Terms and usage restrictions.
- Fallback behavior.

API keys must never be committed to source code or exported with trip data. The optional Geoapify key is entered by the user, stored separately in this browser's local storage, and sent directly to Geoapify. Users must restrict the key to the app's origin using Geoapify's key controls. GitHub Pages or other static hosting may be used only if the provider supports browser credentials and usage restrictions. Backend hosting may be documented but is not required for the MVP.

If a provider times out or is unavailable:

- Show an understandable error.
- Preserve existing data.
- Allow retry.
- Offer manual entry for distance and duration.
- Mark arrival and fuel calculations that depend on unavailable data as estimated or unavailable.
- Preserve prior place results where possible and show a clear retry/error state. Never show a detour time or distance unless a routing response supplies it.

Nearby place search tries Geoapify first when a key is configured, then public OpenStreetMap Overpass instances (global, France, Switzerland, and VK Maps). Named searches without matches also try Photon. Geoapify requests send sampled route coordinates, the selected radius and category, and optional search name; Overpass requests send sampled route coordinates, the chosen category, and search radius; Photon requests send a search term and route bounding box. Detour estimates use the public OSRM demo service and send route and place coordinates. Search results may be incomplete, unverified, or rate-limited. The app must disclose these limitations and must not imply that a business is open, available, or recommended.

## 9. Outputs

### 9.1 Route Screen

- Origin, destination, and all ordered stops.
- Map route.
- Route distance and driving duration.
- Estimated arrival time.
- Alternative routes only when provider data is available.
- Route preference and provider status.
- Nearby-place category and radius search, optional name/brand filtering, map pins, and round-trip detour estimates.
- An explicit action to add a selected place as an editable stop.

### 9.2 Timeline

- Departure.
- Driving intervals.
- Planned stops.
- Arrival and departure time for each stop.
- Total driving time.
- Total stop time.
- Total trip duration.
- Final estimated arrival.
- Break recommendations that exceed the selected limit.

### 9.3 Vehicle and Fuel

- Vehicle summary.
- Full-tank range.
- Current fuel.
- Reserve threshold.
- Fuel required.
- Estimated fuel cost.
- Fuel-stop recommendations.
- Data status and assumptions.

### 9.4 Budget

- Fuel.
- Food.
- Lodging.
- Tolls.
- Miscellaneous.
- Total trip cost.
- Cost per traveler.

### 9.5 Packing

- Default checklist.
- Custom items.
- Checked state.
- Reset for a new trip.

### 9.6 Save and Export

- Trip name and last modified time.
- Save and reopen in browser storage.
- Delete with confirmation.
- Printable HTML or browser print view.
- JSON export.
- JSON import if implemented must validate schema version and required fields.

The exported itinerary must match the plan at export time and must identify values as estimates or unavailable.

## 10. Screens

### Screen 1: Trip Setup

- Enter origin and destination.
- Resolve geocoding matches.
- Enter departure date/time.
- Select route preference.
- Calculate or recalculate a route.

The continue action is disabled until origin and destination are valid.

### Screen 2: Route and Map

- Display route and stops.
- Show route alternatives.
- Reorder or remove stops.
- Select or add stops.
- Retry or replace the route if provider data is unavailable.
- Search for nearby places by category and radius, filter by name/brand, inspect map pins and detours, and explicitly add a place as a stop.

### Screen 3: Vehicle and Fuel

- Enter and edit vehicle/fuel fields.
- Display range and fuel estimates.
- Explain the reserve threshold.
- Add or remove fuel stops.

### Screen 4: Stops and Timeline

- Add, edit, reorder, and remove stops.
- Set stop duration and type.
- Set overnight status.
- Set the maximum driving interval.
- Display calculated arrival/departure values and break warnings.

### Screen 5: Budget

- Enter all budget fields.
- Display category totals and total per traveler.
- Distinguish calculated fuel cost from unavailable fuel cost.

### Screen 6: Packing Checklist

- Manage default and custom items.
- Check/uncheck items.
- Reset the checklist while preserving custom-item intent.

### Screen 7: Save and Export

- Save/reopen/delete trips.
- Print itinerary.
- Export JSON.

Weather and road-awareness or traffic sections must not appear in MVP navigation unless their scope is accepted and implemented. Basic OpenStreetMap attraction discovery is included only as a route-side place category; it is not a curated recommendation or booking feature.

## 11. Persistence and Sharing

The MVP stores trips locally in browser storage. There is no user account or online profile.

Requirements:

- Save a trip with a schema version.
- Reopen all route, stop, vehicle, budget, packing, and preference fields.
- Confirm before delete.
- Preserve unsaved edits until the user navigates away or receives a leave confirmation.
- Recover from corrupted or unsupported saved data without crashing.
- Offer JSON export as a portable copy.
- No precise trip location is sent to analytics or sharing services.

Trip sharing is deferred. Any future sharing implementation must require explicit consent and must clearly disclose what locations and timestamps are shared.

## 12. Accessibility and Responsiveness

The application must:

- Use semantic HTML and associated labels.
- Support keyboard-only operation for all controls.
- Provide visible focus states.
- Use accessible map alternatives and location results.
- Announce loading, success, error, and recalculation results.
- Preserve readable text at browser zoom up to 200%.
- Use text and icons; never rely on color alone.
- Maintain 4.5:1 contrast for normal text and 3:1 for large text.
- Avoid text inputs whose expected format is unclear.
- Provide inline validation plus a summary for form submission errors.
- Support desktop, tablet, and phone layouts.

The default supported widths are 320px, 768px, 1024px, and 1440px. The UI must not require horizontal scrolling at those widths.

## 13. Privacy and Safety

- Do not track a user's location while the app is open or closed.
- Request browser geolocation only through an explicit user action.
- Store trips locally unless the user chooses export or an explicitly approved sharing feature.
- Do not log addresses, stop coordinates, timestamps, or trip details in application logs.
- Do not collect payment or booking information.
- Do not include law-enforcement location information.
- Provide a clear delete action for individual trips and local app data.
- Clearly warn if browser storage may be cleared by private browsing or browser settings.

## 14. Validation Plan

### 14.1 Test Approach

Validation will use a repeatable mix of:

- Manual browser testing.
- Fixed route, fuel, timeline, and budget fixtures.
- Automated unit tests for calculations and validation.
- Automated browser tests for complete workflows and keyboard operation.
- API failure simulation for network and provider errors.
- Break-it testing with invalid, extreme, corrupted, interrupted, and malformed input.

Each test will record the inputs, actual result, expected result, pass/fail status, and evidence. Evidence may include a screenshot, export file, browser log, or automated test output. A feature is complete only when all of its positive, negative, and provider-failure tests pass.

Tests must run at 320 px, 768 px, 1024 px, and 1440 px viewport widths, in the latest supported desktop browsers, with browser zoom at 200% and without a mouse.

### 14.2 Trip Setup and Route Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| Enter a valid origin and destination | A route is calculated and the distance, duration, and map route are shown with provider and retrieval status | The displayed route matches a fixed provider fixture and clearly identifies provider-derived data |
| Preview, manual route, or provider failure without road geometry | The map does not draw a straight line between locations as if it were a road route | Only provider-returned road geometry is drawn; location markers remain visible |
| Search a calculated route for each place category and radius | Matching OpenStreetMap results appear in a list and on the map | Fixture results match category/radius; each pin opens the correct named place |
| Filter route-side results by a business name or brand | Only matching loaded results remain visible | Search for a known fixture brand and verify unrelated places are hidden |
| Search while route coordinates are missing or stale | Search is blocked with an instruction to calculate the route | No Overpass request is sent and the user’s trip data remains unchanged |
| Enter blank or whitespace-only origin/destination | Continue is blocked and each missing field has an inline error | Attempt continue; no route request is made and accessible errors are visible |
| Enter an unrecognized location | The app reports no match and offers manual entry or retry | No route is invented and an understandable no-result message remains visible |
| Geocoding returns two or more matches | The user must select a match; the app does not silently choose | Candidate list appears; selecting each candidate uses its coordinates |
| Origin and destination match exactly | A zero-mile, zero-duration route is created | Distance and duration are `0`, and only one location pin is needed |
| Select each supported route preference | The route request uses the selected supported option | Inspect request/fixture or route summary and verify the selected preference |
| Unsupported route preferences | The option is disabled or labeled unavailable | It cannot be selected as if it were supported |
| Add, rename, reorder, and remove stops | The route legs and all dependent totals update | Leg order follows stop order and timeline, fuel, and stop totals all change |
| Add 50 or more stops or reorder rapidly | The app remains responsive and stale requests cannot win | Final route equals the last committed order and no earlier response replaces it |
| Provider timeout or HTTP error | Existing trip data remains and retry/manual fallback is offered | Trigger timeout; saved fields remain visible and status changes to unavailable |
| Manual distance/duration fallback | The timeline and route totals use manual values and label them estimated | Save/reopen/export preserve values and estimated status |
| Change route preference after stop entry | All route-dependent calculations recalculate once | Final timeline and fuel totals match the new fixture with no stale route |

### 14.3 Vehicle and Fuel Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| Select a supported model year, make, model, and engine/transmission option | The exact EPA record and combined MPG populate; its ID, selection, and source are retained | Displayed MPG matches the selected FuelEconomy.gov record and the selected option is identified |
| Change the selected vehicle after loading its EPA data | The EPA MPG is cleared until a new option is selected; tank capacity, current fuel, trip reserve, and fuel price are cleared to prevent carrying over another vehicle's values | No prior vehicle's data remains attached to the new selection |
| Select an electric-only, hydrogen, missing-MPG, or unmatched option | The unsupported/missing record is not presented as a supported gasoline MPG estimate | A clear status is shown and the user can enter manual fuel economy |
| EPA lookup fails or has no result | Trip planning remains available, an error/retry is shown, and fuel economy can be entered manually | Simulate offline/API failure; no false EPA match is saved |
| Confirm tank capacity and set a trip reserve | Capacity stays user-entered and reserve is labeled as a user-set planning buffer | UI and saved/exported trip do not claim tank or reserve values came from EPA |
| Full, half, empty, reserve-exact, and below-reserve tank levels | Range and remaining-fuel states calculate correctly | UI and unit-test values match the formulas in Section 7.2 |
| MPGs of 1 and 100 | Extreme values work or receive a documented validation error | Unit fixtures complete without division or overflow failures |
| Tank capacities of 1 and 200 gallons | Valid boundaries work and units remain consistent | Range, fuel, and displayed labels match conversion fixtures |
| Reserve greater than tank capacity | Field is rejected with an inline explanation | Saving/calculation is blocked until corrected |
| Fuel level greater than tank capacity | Field is rejected | No overflowing or negative values are calculated |
| Negative, text, infinity, `NaN`, exponent, or extra-symbol input | Input is blocked or sanitized | Browser and unit tests produce validation errors, not `Infinity` or crashes |
| 100-mile, 20-MPG fixture in Section 14.7 | Fuel required is 5 gallons; full range is 200 miles; reserve and fuel-needed values match | Unit test or manual calculator matches every expected result |
| Route with insufficient fuel | One or more refill recommendations appear before reserve is reached | Recommendation shows the correct distance and explains remaining range |
| Refill omitted or set to zero | The app does not assume fuel was added | Fuel remaining stays unchanged and recommendation remains |
| Missing station price or route data | No fake price or detour appears; status is clear | UI and export identify unavailable or estimated values |
| Switch miles/gallons to km/liters | Existing values convert consistently | Tank range, fuel, and labels match a conversion fixture |

### 14.4 Timeline and Break Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| Route with no stops | Departure equals first arrival; stop time is zero; final arrival equals departure plus route duration | Fixed-duration fixture produces exact timestamps within one minute |
| Add, edit, reorder, or remove multiple stops | Every arrival/departure and total updates | Timeline equals the formula in Section 7.5 |
| Enter equivalent stop durations in minutes and hours, including 1, 24, and 168 hours | The UI converts the choice to the same stored minute duration and totals/dates update correctly | Compare equivalent minute/hour fixtures; verify 0–10,080 minutes is enforced |
| Maximum interval exactly met | No exceed warning appears | Boundary fixture passes in both UI and unit tests |
| Maximum interval exceeded | Continuous-driving interval and break recommendation are identified | Warning identifies the exact route interval |
| Rest, meal, fuel, custom, and overnight stop durations | Eligible stops reset continuous driving; zero-duration stops do not | Fixture shows the next interval starting at the intended stop departure |
| Departure on DST start/end dates | Arrival and duration account for elapsed time and timezone | Compare against timezone-aware DST fixtures |
| Overnight stop across multiple dates | Timeline remains chronological | UI and export show correct dates with no negative duration |
| Change stop duration or order | Timeline recalculates without a reload | All arrival/departure fields update and stale values disappear |

### 14.5 Budget Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| 1 and 100 travelers | Cost per traveler is divided correctly | Displayed result differs from `total / travelers` by no more than 1 cent |
| 0, negative, or nonnumeric traveler count | Entry and saving are rejected | Inline error appears and no division by zero or negative value occurs |
| Blank cost fields | Blank fields act as zero after save or are clearly incomplete | Category totals and export match the documented interpretation |
| Negative or malformed cost input | Entry is rejected | No negative total is saved and an accessible field error appears |
| Two-decimal and many-decimal input | Display rounds only at presentation | Calculation fixture verifies stored precision and final display |
| Missing fuel price | Fuel cost is “not estimated,” never zero | Fuel category, trip total, and export retain unavailable status |
| Route distance or fuel price changes | Fuel cost and trip total recalculate | Fixed calculation confirms no stale category remains |

### 14.6 Packing, Save, Reopen, Export, and Print Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| Check/uncheck, add custom item, and reset packing | Packing state follows the UI rules | Reload and verify state; reset behavior matches the specification |
| Save, reopen, and delete a complete trip | Every trip section reopens unchanged and delete requires confirmation | Export before/after save; only selected trip is removed |
| Reload or close/reopen the browser | Saved trip remains unless private-storage rules apply | Reopen and compare every major field |
| Unsaved edits then leave or reload | The user receives a leave confirmation | Browser test confirms cancellation and navigation behavior |
| Export JSON, change plan, and import export | Import restores the exact export-time schema and statuses | Restored trip differs only from fields changed after export |
| Malformed, missing, non-JSON, or wrong-schema import | Import fails safely and existing trip remains | No crash or partial overwrite; retry/cancel is available |
| Corrupt or unsupported browser storage | Recovery error appears and app does not crash | Valid trips remain accessible and corrupted entry can be removed |
| Browser storage unavailable or full | App reports failure and preserves unsaved state in memory | Retry, delete, and export remain possible; no false saved confirmation |
| Print itinerary | Required sections fit and remain readable | Print preview and printed fixture include route, stops, totals, and status labels |
| Export after provider failure | Estimate/unavailable labels remain attached to affected values | JSON/print output contains no falsely confirmed data |

### 14.7 Manual Fuel Fixture

Use this fixture independently of route-provider tests:

| Input | Expected result |
|---|---|
| 100-mile route | Route distance is 100 miles |
| 20 MPG | Fuel required is 5 gallons |
| 10-gallon tank | Full-tank range is 200 miles |
| 2-gallon reserve | Reserve threshold is 2 gallons |
| 1 gallon currently remaining | Current fuel is below reserve |
| No stops | One or more refill points are recommended before completing the route |

Pass evidence is a unit-test assertion or manual calculation showing every result. It does not prove that provider distances or stations are correct.

### 14.8 Accessibility and Break-It Browser Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| Keyboard-only setup, route, stop, budget, save, export, and delete | Every workflow is reachable and operable with visible focus | Manual tab/Enter/Escape walkthrough and automated accessibility scan pass |
| Screen-reader labels and status updates | Fields have names and loading, success, and errors are announced | Inspect accessibility tree and verify live-region announcements |
| Contrast and color-only states | Text meets contrast thresholds and states use text/icons | Automated scan and manual review pass |
| 320 px viewport | No page-level horizontal overflow or clipped primary actions | Screenshot and scroll-width assertion pass |
| 768 px, 1024 px, and 1440 px viewports | Layout remains readable and usable | Screenshots and interactions pass at each width |
| Browser zoom to 200% | Content reflows and controls remain reachable | Manual keyboard/pointer test has no overlap or clipping |
| Reduced-motion setting | Animations do not interfere | Loading and map transitions respect browser preference |
| Geolocation is never requested by default | App does not ask or track location on load | Permission and network logs show no geolocation request |
| Geolocation request is denied | App handles denial and remains usable | Manual entry and route planning continue |
| Device goes offline after saving | Saved trip opens and existing route retains provider status | Disconnect network and reopen/edit/save locally |
| Network drops during provider request | Loading ends in timeout/error and data is preserved | Trigger interruption; no crash or false success state |
| Inspect logs and network payloads | Addresses and trip details are not sent to unrelated analytics | Review network/application logs |
| Malicious or enormous JSON/XSS/prototype-pollution fixture | Input is validated and unexpected properties/scripts do not execute | Security fixtures are blocked or ignored and app remains stable |
| Delete trip and clear local data | Selected trip and app trip data are removed as disclosed | Storage UI contains no selected trip or disclosed trip data |

### 14.9 Acceptance Thresholds

- Route distance, duration, and provider status must match a fixed provider fixture or be clearly labeled manual/estimated/unavailable.
- Timeline arrival/departure errors must be less than one minute for fixed test route durations.
- Fuel calculations must retain at least two decimal places internally.
- Cost per traveler must equal total cost divided by traveler count within 1 cent.
- Invalid required fields must block saving/calculation and show an inline explanation.
- Route, stop, and budget changes must trigger recalculation without a full page reload.
- Provider failures must not clear route, stop, vehicle, budget, packing, or saved trip data.
- Place detour time and distance must match provider results or be clearly unavailable; no fabricated detour may be shown.
- Unsupported or corrupt saved trips must not crash the application.
- Printed/exported itinerary values must match the plan at export time and retain estimate/unavailable status.
- No horizontal overflow may occur at the four supported widths.
- Every MVP workflow must be completable using only a keyboard.

### 14.10 Nearby Place and Detour Tests

| What to test | What should happen | How we know it worked |
|---|---|---|
| Search each supported category along a live route | Nearby fuel, fast food, restaurants/cafes, hotels, rest areas, or attractions appear as category-matching results and map pins | With a Geoapify key, fixture Geoapify results for supported categories; without a key, fixture Overpass results. Inspect category, location, and pin for every result |
| Search by a specific chain, hotel, or business name | Results are filtered by name, brand, or operator without losing the underlying route | Fixture includes matching and nonmatching names; only matching results remain |
| Search a business name such as Costco with gas stations selected | The search queries name, brand, and operator tags across place types and returns matching businesses in the configured corridor | Mock a Costco wholesale store and Costco fuel station in range plus an unrelated or out-of-range feature; both Costcos appear as dots and the unrelated features do not |
| Geoapify returns matching places for a named search | Geoapify is tried first and successful matches prevent unnecessary fallback requests | Save a fixture key; mock both Costco wholesale and Costco fuel features within the line buffer and an out-of-corridor feature; verify the in-corridor pins appear and Overpass/Photon are not queried |
| Geoapify returns no matches or fails | The app proceeds to OpenStreetMap; a named search then proceeds to Photon when needed | Mock Geoapify as empty, HTTP error, malformed JSON, and timeout; verify fallback order, provider source, final error details, and preservation of previous results |
| Save or clear a Geoapify key | The key is stored only in this browser and never enters saved/exported trip data | Save a fixture key, reload and verify its masked field/status, inspect a trip export for absence of the key, then clear it and verify Geoapify is skipped |
| Search rest areas with a Geoapify key | The app uses OpenStreetMap for this category because Geoapify has no dedicated rest-area category | Verify no Geoapify request is made for a category-only rest-area search and the Overpass query is used |
| Search for Maverick using its common Maverik brand spelling | The search includes Maverick and Maverik matches in the configured corridor | Mock both spellings in range and verify both appear as results |
| The first Overpass instance returns valid empty data while another has matches | With Geoapify unconfigured or empty, the app tries the next Overpass instance instead of reporting no places prematurely | Mock an empty first response and a matching place in the second response; verify the place appears |
| The global, France, and Switzerland Overpass services fail or return empty data while VK Maps has matches | With Geoapify unconfigured or empty, the app tries VK Maps and displays only matching results in the selected corridor | Mock the first service as HTTP 502, the second as a network error, the third as empty, and VK Maps with one in-corridor match; verify it appears and Photon is not queried |
| An Overpass capacity response or Photon connection failure clears on retry | After Geoapify and any earlier fallback return no matches, the app retries only transient failures with bounded delays | Mock two primary Overpass 502 responses followed by a matching result, and separately a Photon network error followed by GeoJSON; both searches return the in-corridor result without an error |
| All Overpass responses have no matching place for a name search | After Geoapify returns no matches, Photon is queried within a route bounding box and only places within the selected corridor are shown | Mock empty Geoapify and Overpass responses and Photon results inside and outside the corridor; only the in-corridor match appears |
| An Overpass provider is unavailable during a named search | After Geoapify returns no matches, the app uses Photon as a fallback and reports the active source | Mock Geoapify and Overpass failures and Photon GeoJSON for in-corridor and out-of-corridor places; verify only in-corridor results appear and the source is identified |
| Click a place before or after a planned fuel stop | The popup reports route distance from the closest preceding planned fuel stop, otherwise from the trip origin | Use fixed route geometry with known mile markers and fuel stops before and after the candidate; distances match the along-route fixture |
| Click a place pin or its accessible result action | The app requests a route from the nearest point on the planned route, to the place, and back to the same route point | Fixed OSRM fixture yields the exact round-trip distance and duration; detour geometry is highlighted |
| Add a place after estimating its detour | The add-stop form uses its name, coordinates, suggested type, and editable duration; the main route is marked stale until recalculated | Recalculate and verify the stop is included at the correct coordinates and duration |
| Select a place whose routing request fails or has no route | No time or distance is invented; the error is visible and the user may still add it without an estimate | Simulate timeout, HTTP error, malformed JSON, and `NoRoute`; no estimate appears |
| Overpass returns no results, rate-limits, times out, or returns malformed data | A clear status appears, existing trip fields remain, and retry is available | Simulate empty results, HTTP 429/5xx, timeout, and malformed payload; verify no crash or data loss |
| The primary Overpass instance returns HTML, invalid JSON, or an HTTP/network error | The alternate public instance is tried; if both fail, the user sees each provider failure and can retry | Fixture the first instance to fail and the second to return results; then fail both and verify a useful error with prior results preserved |
| Search a route with missing coordinates, a stale route, or a very long geometry | Search is blocked when locations are invalid/stale and remains responsive for valid long routes | Verify no request for invalid routes; assert the route is sampled and the browser remains responsive |
| Return a place name containing HTML/script-like text | The name is displayed as text and never executes | Inject `<img onerror=...>` in the fixture; no script runs and the map/list remain usable |
| Switch units after loading nearby places | Distances and search-radius labels use the selected unit without changing stored route coordinates | Compare miles/km display conversions and check the same places remain selected |
| Use the place search and detour workflow with only a keyboard | Category, radius, brand filter, result actions, and add-stop form are reachable and operable | Complete a full fixture-backed workflow with Tab, Enter, and Escape |

## 15. Team Workflow

- All team members contribute through the shared repository.
- Each member uses their own GitHub account.
- Each member maintains `prompt-logs/<github-username>.md` with AI prompts recorded verbatim, if required by the assignment.
- Members communicate assigned features before changing shared files.
- Members pull before starting work and before merging.
- Changes are tested before commit and push.
- Shared files receive team review before major changes.
- Merge conflicts are resolved without discarding another member's work.
- AI assistance is reviewed by a team member before inclusion.
- Feature assignments may change after MVP scope and team availability are confirmed.

### Team Responsibilities

- Gabe Koenig (@gabekoenig) — Overall implementation lead and app-substance owner. Responsible for the working application, shared data model, trip setup and route behavior, stops and timeline, vehicle and fuel calculations, budget and packing, local persistence, export, and integration across features.
- Daxton Roberts (@DaxR10) — Specification and validation owner. Responsible for keeping `spec.md` aligned with the built application and maintaining the validation plan, test coverage, acceptance criteria, and verification evidence.
- Owen Alvord (@OwenAlvord) — Documentation and product presentation owner. Responsible for `README.md`, at least two application screenshots, setup and GitHub Pages instructions, the team contribution report, and links to outside resources and data sources.

Gabe leads implementation and resolves cross-feature technical decisions. Daxton reviews feature behavior against the specification and validates that acceptance criteria remain measurable. Owen reviews the user-facing workflow and records how the team implemented and documented it. All team members review shared-file changes, test the work assigned to them, and contribute through their own GitHub account.

### Development Sequence

1. Confirm MVP scope and provider choice.
2. Implement a shared data model and validation.
3. Implement trip setup and route calculation.
4. Implement stops and timeline.
5. Implement vehicle and fuel calculations.
6. Implement budget and packing.
7. Implement local save, print, and JSON export.
8. Complete required validation and responsive/accessibility tests.
9. Add deferred features only after the MVP acceptance criteria pass.

## 16. Out of Scope

Excluded from this project unless the scope is formally changed:

- Full turn-by-turn navigation.
- Booking or payment processing.
- User accounts and remote profiles.
- Guaranteed real-time data.
- Live location or trip progress tracking.
- Commercial travel-service operations.
- Police-location tracking or law-enforcement evasion features.
- Any feature that cannot be implemented, tested, and maintained within the course timeframe.

## 17. Future Feature Ideas

Features not included in the MVP and not commitments:

- Live fuel prices.
- Weather and severe-weather alerts.
- Traffic, construction, closures, and hazards.
- Attractions and points of interest.
- Scenic route optimization.
- Overnight lodging suggestions.
- Hotel, restaurant, and attraction recommendations.
- Emergency preparedness checklist.
- Saved vehicles and trip templates.
- Trip sharing and group expenses.
- Online account sync.
- Trip progress tracking.
- Trip comparison.

Each future feature requires a design review, provider decision, cost estimate, privacy review, validation plan, and explicit scope acceptance.

## 18. Project Goal

Create a reliable MVP that helps a user plan and review a road trip using clear estimates, editable stops, useful calculations, local persistence, and accessible responsive screens. The team will prioritize working, testable functionality over a broad set of integrations and will document all assumptions and unavailable data.
