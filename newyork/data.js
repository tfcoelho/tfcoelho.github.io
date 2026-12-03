/* New York, 3–5 Dec 2026: everything the page shows comes from this file.

   EDITING
   - Times are New York local, 24 h "HH:MM" (shown as 12 h on the page). approx: true adds a "~".
   - Each stop's `leg` is the trip from that stop to the NEXT one. mode: walk | subway | taxi | ferry | train | bus.
     minutes drives the "leave in" countdown; km is shown in metric (under 1 km as metres).
   - `photo` is a key into `photos` below (files live in img/<key>-800|1600.avif|webp). null = gradient placeholder.
   - `mapsQuery` (optional) is what "Open in Google Maps" searches for; without it, the coordinates are used.
   - `also` adds extra pins / links for stops that cover more than one spot.
   - `alternatives` show under "Not feeling it? Swap".
   - `myPhotos`: after the trip, add your own shots, e.g.
       myPhotos: [{ src: "mine/dumbo-01.webp", alt: "Manhattan Bridge at blue hour", caption: "6:41 AM, 85 mm" }]
     The card then shows them first, with a Planned / Shot toggle.
   - `privateLabel` is never rendered. Note: this file is public on the site and in the repo.
*/
window.TRIP = {
  title: "New York",
  kicker: "Three days · 3–5 December 2026",
  lede: "Blue hour, bridges, the tree and two Supreme stores. Camera ready.",
  tz: "America/New_York",
  utcOffset: "-05:00", // EST all trip long
  heroPhoto: "hero",

  base: {
    name: "Hotel (Downtown Brooklyn)",
    privateLabel: "Hampton Inn Brooklyn Downtown",
    lat: 40.6950, lng: -73.9830
  },

  days: [
    // ───────────────────────────── THURSDAY ─────────────────────────────
    {
      id: "thu", date: "2026-12-03", tab: "Thu 3",
      title: "Arrive, Supreme drop day, Times Square at night",
      sun: { sunrise: "07:01", sunset: "16:30", blueHour: "06:31" },
      weather: { summary: "Mostly cloudy", low: 4, high: 13 },
      stops: [
        {
          id: "thu-lga", time: "15:18", kind: "logistics",
          name: "Land at LaGuardia (LGA)", area: "Queens · Terminal B",
          desc: "UA1332 from Chicago O'Hare lands 3:18 PM.",
          tip: "No photo plans. Have a power bank and get moving.",
          lat: 40.7740, lng: -73.8720, mapsQuery: "LaGuardia Airport Terminal B",
          photo: "lga",
          leg: { mode: "taxi", text: "Taxi or Uber to the hotel, slow in rush hour", minutes: 55, km: 16,
                 alt: "Cheap option: free Q70 “LaGuardia Link” bus to Jackson Heights–Roosevelt Av, then the F train to Jay St–MetroTech (~70 min)." }
        },
        {
          id: "thu-hotel", time: "17:00", approx: true, kind: "logistics",
          name: "Hotel (Downtown Brooklyn)", area: "Downtown Brooklyn",
          desc: "Check in, drop the bags.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true,
          leg: { mode: "taxi", text: "Taxi to Williamsburg", minutes: 18, km: 5,
                 alt: "Or the G train from Hoyt–Schermerhorn to Metropolitan Av + 12 min walk (~30 min)." }
        },
        {
          id: "thu-supreme-bk", time: "17:30", approx: true,
          name: "Supreme Brooklyn", area: "152 Grand St, Williamsburg",
          desc: "Thursday is drop day, so the new stock is in. The store has an indoor skate bowl. Check it's open until 7 PM before going; if the flight is late, skip it (Supreme Bowery is on Friday).",
          tip: "The storefront and Grand St at blue hour or after dark, under the street lights. 35 mm.",
          tags: ["shopping"],
          lat: 40.7147, lng: -73.9620, mapsQuery: "Supreme, 152 Grand St, Brooklyn, NY 11249",
          photo: null,
          alternatives: [
            { name: "Brooklyn Bridge Park, Pier 1 (night skyline)", area: "DUMBO / Brooklyn Heights",
              desc: "20 min walk from the hotel. Long exposures braced on the railings, no tripod. Good if you're tired.",
              tags: ["free"], lat: 40.7020, lng: -73.9967, mapsQuery: "Brooklyn Bridge Park Pier 1", photo: "pier1-night" },
            { name: "Domino Park", area: "Williamsburg",
              desc: "The Williamsburg Bridge lit up at night, 10 min walk from Supreme.",
              tags: ["free"], lat: 40.7144, lng: -73.9680, mapsQuery: "Domino Park, Brooklyn", photo: "domino-park" }
          ],
          leg: { mode: "subway", text: "L from Bedford Av → 14 St–Union Sq, then N/Q/R/W → Times Sq–42 St", minutes: 35, km: 9 }
        },
        {
          id: "thu-midtown", time: "19:30", approx: true,
          name: "Rockefeller Center tree + Times Square", area: "Midtown",
          desc: "The crowded, full-energy version (Friday morning gets the empty one). The two are a 10 min walk apart.",
          tip: "Times Square from the red TKTS steps. At Rockefeller, shoot the tree from the Channel Gardens on 5th Ave looking west. Fast prime; let people blur at 1/15 s.",
          tags: ["free", "crowded"],
          lat: 40.7580, lng: -73.9855, mapsQuery: "Times Square, New York",
          also: [{ name: "Rockefeller Center tree", lat: 40.7587, lng: -73.9787, mapsQuery: "Rockefeller Center Christmas Tree" }],
          photo: "rockefeller-tree",
          alternatives: [
            { name: "Bryant Park Winter Village", area: "Midtown",
              desc: "Holiday market and ice rink. Calmer.",
              tags: ["free"], lat: 40.7536, lng: -73.9832, mapsQuery: "Bank of America Winter Village at Bryant Park", photo: "bryant-park" },
            { name: "Top of the Rock (paid)", area: "30 Rockefeller Plaza",
              desc: "Night skyline with the Empire State Building.",
              tags: ["booking needed"], lat: 40.7593, lng: -73.9794, mapsQuery: "Top of the Rock, New York", photo: "top-of-the-rock" }
          ],
          leg: { mode: "subway", text: "Q or N from Times Sq–42 St → DeKalb Av, then 5 min walk", minutes: 30, km: 9 }
        },
        {
          id: "thu-back", time: "21:00", approx: true, kind: "logistics",
          name: "Back at the hotel", area: "Downtown Brooklyn",
          desc: "Sleep early: the alarm is set for 5:40 AM, for the bridge at sunrise.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true
        }
      ]
    },

    // ───────────────────────────── FRIDAY ─────────────────────────────
    {
      id: "fri", date: "2026-12-04", tab: "Fri 4",
      title: "Brooklyn Bridge at sunrise, Central Park, Supreme, Vessel sunset",
      sun: { sunrise: "07:02", sunset: "16:30", blueHour: "06:32" },
      weather: { summary: "Cloudy, rain likely at night", low: 8, high: 14 },
      stops: [
        {
          id: "fri-leave", time: "06:10", kind: "logistics",
          name: "Leave the hotel on foot", area: "Downtown Brooklyn",
          desc: "Out the door with the ultra-wide on. The bridge entrance is 10 minutes away.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true,
          leg: { mode: "walk", text: "West on Tillary St to the bridge walkway at Adams St", minutes: 10, km: 0.6 }
        },
        {
          id: "fri-bridge", time: "06:20",
          name: "Brooklyn Bridge at sunrise", area: "Tillary St → City Hall Park",
          desc: "Walk across through blue hour (from ~6:32) and sunrise (7:02). The sun rises behind you, so the towers and the Lower Manhattan skyline catch the first light ahead. ~1.8 km, about an hour with photos. Friday looks cloudy, so it may be moody rather than golden; Saturday's DUMBO sunrise is the clear-sky backup.",
          tip: "Blue hour: from the first tower, the lit cables lead straight into the skyline. 16–35 mm. At sunrise, turn round for the sun rising behind the Brooklyn tower, then swap to a 70–200 for the skyscraper tops catching the light. Stay out of the bike lane.",
          tags: ["free", "sunrise", "early"],
          lat: 40.6960, lng: -73.9881, mapsQuery: "Brooklyn Bridge pedestrian entrance, Tillary St & Adams St, Brooklyn",
          also: [{ name: "Manhattan end, City Hall Park", lat: 40.7127, lng: -74.0040, mapsQuery: "City Hall Park, New York" }],
          photo: "brooklyn-bridge",
          alternatives: [
            { name: "Manhattan Bridge walkway at sunrise", area: "Jay St & Sands St entrance",
              desc: "Quieter, behind a chain-link fence, with the Brooklyn Bridge in view (better for shots of it). Lands in Chinatown: take the N/Q from Canal St to 57 St–7 Av instead.",
              tags: ["free", "sunrise"], lat: 40.7004, lng: -73.9866, mapsQuery: "Manhattan Bridge pedestrian path, Jay St, Brooklyn", photo: "manhattan-bridge-walk" },
            { name: "Grand Central main concourse (if it's pouring)", area: "Midtown East",
              desc: "Rain-proof: the concourse nearly empty early, light from the big windows. 4/5 from Borough Hall → Grand Central–42 St (~20 min). Tiffany is 15 min on foot afterwards.",
              tags: ["free", "indoor", "rain-proof"], lat: 40.7527, lng: -73.9772, mapsQuery: "Grand Central Terminal Main Concourse", photo: "grand-central" }
          ],
          leg: { mode: "subway", text: "R or W from City Hall → 5 Av/59 St, then 3 min walk", minutes: 25, km: 7 }
        },
        {
          id: "fri-tiffany", time: "08:00",
          name: "Tiffany & Co. “The Landmark”", area: "727 Fifth Ave at 57th St",
          desc: "The Breakfast at Tiffany's shot at the window, coffee and pastry in hand. Fifth Avenue is busier by 8, but the windows are lit and the store doesn't open until 10.",
          tip: "Shoot from the kerb across the sidewalk, slightly to the side to avoid reflections. 35–50 mm. The window displays are lit early.",
          tags: ["free", "early"],
          lat: 40.7626, lng: -73.9738, mapsQuery: "Tiffany & Co., 727 Fifth Avenue, New York",
          photo: "tiffany",
          alternatives: [
            { name: "Blue Box Café breakfast (6th floor)", area: "Inside Tiffany",
              desc: "Only with a Resy reservation. They open 30 days ahead and sell out; check for cancellations.",
              tags: ["booking needed", "indoor"], lat: 40.7626, lng: -73.9738, mapsQuery: "Blue Box Cafe, 727 Fifth Avenue, New York", photo: "tiffany" },
            { name: "The Plaza Hotel facade + Pulitzer Fountain", area: "Grand Army Plaza",
              desc: "3 min walk.",
              tags: ["free"], lat: 40.7646, lng: -73.9743, mapsQuery: "Pulitzer Fountain, New York", photo: "plaza-hotel" }
          ],
          leg: { mode: "walk", text: "Across Grand Army Plaza, into the park at 60th & 5th", minutes: 5, km: 0.4 }
        },
        {
          id: "fri-gapstow", time: "08:25",
          name: "Gapstow Bridge & The Pond", area: "Central Park",
          desc: "The stone bridge over the pond with the Midtown skyline behind.",
          tip: "Stand on the path on the north-west side of the pond, looking south-east. 24–35 mm.",
          tags: ["free"],
          lat: 40.7669, lng: -73.9738, mapsQuery: "Gapstow Bridge, Central Park",
          photo: "gapstow",
          alternatives: [
            { name: "Wollman Rink", area: "Central Park",
              desc: "Skaters with the skyline behind.",
              tags: ["free"], lat: 40.7678, lng: -73.9745, mapsQuery: "Wollman Rink, Central Park", photo: "wollman" }
          ],
          leg: { mode: "walk", text: "North through the park to The Mall", minutes: 10, km: 0.8 }
        },
        {
          id: "fri-mall", time: "08:50",
          name: "The Mall → Bethesda Terrace → Bow Bridge", area: "Central Park",
          desc: "A tunnel of elms on Literary Walk, the arcade under Bethesda Terrace with its Minton tile ceiling (rain-proof), and Bow Bridge with the Upper West Side towers behind.",
          tip: "Literary Walk with a long lens to compress the trees. Bow Bridge from the east bank of the lake, for the San Remo towers behind it.",
          tags: ["free"],
          lat: 40.7709, lng: -73.9718, mapsQuery: "Literary Walk, Central Park",
          also: [
            { name: "Bethesda Terrace", lat: 40.7740, lng: -73.9708, mapsQuery: "Bethesda Terrace, Central Park" },
            { name: "Bow Bridge", lat: 40.7756, lng: -73.9718, mapsQuery: "Bow Bridge, Central Park" }
          ],
          photo: "bow-bridge",
          alternatives: [
            { name: "Bethesda Arcade only (if it's raining)", area: "Central Park",
              desc: "Covered. Good for portraits and symmetry.",
              tags: ["free", "rain-proof"], lat: 40.7740, lng: -73.9708, mapsQuery: "Bethesda Terrace Arcade", photo: "bethesda-arcade" }
          ],
          leg: { mode: "walk", text: "Out at 72nd St / 5th Ave or back to Central Park South", minutes: 10, km: 0.9 }
        },
        {
          id: "fri-breakfast", time: "09:45", kind: "logistics",
          name: "Breakfast", area: "Near Central Park South (flexible)",
          desc: "Warm up, charge the batteries.",
          lat: 40.7655, lng: -73.9760, mapsQuery: "breakfast near Central Park South, New York", photo: null,
          leg: { mode: "subway", text: "N/R/W from 5 Av/59 St → Prince St, then 8 min walk east", minutes: 23, km: 5 }
        },
        {
          id: "fri-supreme-bowery", time: "11:00",
          name: "Supreme, 190 Bowery", area: "Bowery / Nolita",
          desc: "The Manhattan flagship, in a former bank building from 1898. Be there at opening, when the line is shortest. Bring a physical card.",
          tip: "The full facade from across Bowery. 28 mm.",
          tags: ["shopping"],
          lat: 40.7211, lng: -73.9940, mapsQuery: "Supreme, 190 Bowery, New York",
          photo: "supreme-bowery",
          alternatives: [
            { name: "Kith SoHo", area: "337 Lafayette St",
              desc: "Within a 10 min walk.", tags: ["shopping"],
              lat: 40.7256, lng: -73.9947, mapsQuery: "Kith, 337 Lafayette St, New York", photo: null },
            { name: "Extra Butter LES", area: "125 Orchard St",
              desc: "Within a 10 min walk.", tags: ["shopping"],
              lat: 40.7196, lng: -73.9896, mapsQuery: "Extra Butter, 125 Orchard St, New York", photo: null },
            { name: "Stadium Goods", area: "47 Howard St",
              desc: "Within a 10 min walk.", tags: ["shopping"],
              lat: 40.7201, lng: -74.0019, mapsQuery: "Stadium Goods, 47 Howard St, New York", photo: null }
          ],
          leg: { mode: "walk", text: "Down into Chinatown / Little Italy", minutes: 8, km: 0.6 }
        },
        {
          id: "fri-lunch", time: "12:00", kind: "logistics",
          name: "Lunch", area: "Chinatown / Little Italy / SoHo",
          desc: "Flexible.",
          lat: 40.7158, lng: -73.9970, mapsQuery: "Mott Street, Chinatown, New York", photo: "chinatown",
          leg: { mode: "subway", text: "J/Z from Bowery → Fulton St, then 5 min walk", minutes: 15, km: 2.2,
                 alt: "Or walk ~30 min through Chinatown and City Hall." }
        },
        {
          id: "fri-museum", time: "13:15",
          name: "9/11 Museum (optional)", area: "180 Greenwich St",
          desc: "Timed ticket, about 2 hours. The free outdoor pools are on Saturday morning anyway.",
          tags: ["booking needed", "indoor", "optional", "rain-proof"],
          lat: 40.7114, lng: -74.0134, mapsQuery: "9/11 Memorial & Museum, 180 Greenwich St, New York",
          photo: "911-museum",
          alternatives: [
            { name: "High Line walk", area: "Gansevoort St → Hudson Yards",
              desc: "Start at Gansevoort St and walk 2.3 km north. It ends at the Vessel.",
              tags: ["free"], lat: 40.7399, lng: -74.0080, mapsQuery: "High Line, Gansevoort Street entrance", photo: "high-line" },
            { name: "Chelsea Market", area: "75 9th Ave",
              desc: "Indoor food hall, on the way to the High Line.",
              tags: ["indoor", "rain-proof"], lat: 40.7424, lng: -74.0060, mapsQuery: "Chelsea Market, 75 9th Ave, New York", photo: "chelsea-market" }
          ],
          leg: { mode: "subway", text: "E from World Trade Center → 34 St–Penn Station, then 10 min walk west", minutes: 25, km: 5.5 }
        },
        {
          id: "fri-vessel", time: "15:30",
          name: "The Vessel", area: "20 Hudson Yards",
          desc: "Timed climbing ticket (book on the day). Sunset is ~4:30 over the Hudson from the top levels.",
          tip: "From the ground, shoot straight up through the honeycomb with an ultra-wide. On the upper levels, frame the stairs against the sunset to the west.",
          tags: ["booking needed", "sunset"],
          lat: 40.7538, lng: -74.0022, mapsQuery: "Vessel, Hudson Yards, New York",
          photo: "vessel",
          alternatives: [
            { name: "Edge observation deck (paid)", area: "30 Hudson Yards",
              desc: "Glass floor, sunset over New Jersey.",
              tags: ["booking needed", "sunset"], lat: 40.7539, lng: -74.0011, mapsQuery: "Edge, 30 Hudson Yards, New York", photo: "edge" },
            { name: "SUMMIT One Vanderbilt (paid)", area: "Midtown East",
              desc: "Mirror rooms and the Empire State Building.",
              tags: ["booking needed", "sunset", "indoor"], lat: 40.7531, lng: -73.9787, mapsQuery: "SUMMIT One Vanderbilt, New York", photo: "summit" }
          ]
        },
        {
          id: "fri-lights", time: "17:00",
          name: "Hudson Yards holiday lights", area: "Same place",
          desc: "The holiday light show at the Vessel after dark (Shine Bright, until 7 Jan).",
          tip: "Gold lights at the base, the Vessel above them. Shoot from low down and let the lights fill the foreground.",
          tags: ["free"],
          lat: 40.7536, lng: -74.0020, mapsQuery: "Hudson Yards Public Square, New York",
          photo: "hudson-yards-lights",
          alternatives: [
            { name: "Times Square in the rain", area: "Midtown",
              desc: "If you skipped it Thursday: wet neon reflections.",
              tags: ["free"], lat: 40.7580, lng: -73.9855, mapsQuery: "Times Square, New York", photo: "times-square-rain" }
          ],
          leg: { mode: "subway", text: "A/C from 34 St–Penn Station → Jay St–MetroTech, then 8 min walk", minutes: 38, km: 9 }
        },
        {
          id: "fri-back", time: "18:30", approx: true, kind: "logistics",
          name: "Back at the hotel", area: "Downtown Brooklyn",
          desc: "Rain is likely tonight. Sleep early: tomorrow is sunrise.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true
        }
      ]
    },

    // ───────────────────────────── SATURDAY ─────────────────────────────
    {
      id: "sat", date: "2026-12-05", tab: "Sat 5",
      title: "DUMBO sunrise, WTC, the Staten Island Ferry, fly home",
      sun: { sunrise: "07:03", sunset: "16:30", blueHour: "06:33" },
      weather: { summary: "Partly cloudy after the rain", low: 6, high: 19, note: "Best sunrise chance of the trip" },
      stops: [
        {
          id: "sat-leave", time: "06:10", kind: "logistics",
          name: "Leave the hotel on foot", area: "Downtown Brooklyn",
          desc: "Ask the front desk to hold your bags after checkout.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true,
          leg: { mode: "walk", text: "Via Cadman Plaza to Washington St", minutes: 20, km: 1.6 }
        },
        {
          id: "sat-washington", time: "06:35",
          name: "Washington St, DUMBO", area: "Washington St & Water St",
          desc: "The Manhattan Bridge framed between brick buildings, with the Empire State Building in the arch. Empty street at blue hour.",
          tip: "Stand in the middle of the cobblestones between Water St and Front St. 50–85 mm to compress the bridge. Watch for cars.",
          tags: ["free", "sunrise", "early"],
          lat: 40.7033, lng: -73.9897, mapsQuery: "Washington St & Water St, Brooklyn, NY",
          photo: "washington-st",
          alternatives: [
            { name: "Manhattan Bridge from Pebble Beach", area: "DUMBO waterfront",
              desc: "If the street is already busy. It's the next stop anyway.",
              tags: ["free", "sunrise"], lat: 40.7044, lng: -73.9905, mapsQuery: "Pebble Beach, Brooklyn", photo: "pebble-beach" }
          ],
          leg: { mode: "walk", text: "Down to the water at Pebble Beach", minutes: 4, km: 0.3 }
        },
        {
          id: "sat-pier1", time: "06:55",
          name: "Pebble Beach / Pier 1", area: "Brooklyn Bridge Park",
          desc: "Sunrise (~7:03) is behind you, so the Lower Manhattan skyline and the Brooklyn Bridge light up gold. Jane's Carousel is next to it.",
          tip: "Pier 1 railing for the full skyline and bridge at 24–70 mm. Pebble Beach for the Manhattan Bridge with rocks in the foreground.",
          tags: ["free", "sunrise"],
          lat: 40.7044, lng: -73.9905, mapsQuery: "Pebble Beach, Brooklyn",
          also: [{ name: "Pier 1", lat: 40.7020, lng: -73.9967, mapsQuery: "Brooklyn Bridge Park Pier 1" }],
          photo: "pier1-sunrise",
          alternatives: [
            { name: "Brooklyn Heights Promenade", area: "Brooklyn Heights",
              desc: "Elevated skyline view, 10 min from the hotel, if you'd rather sleep longer.",
              tags: ["free", "sunrise"], lat: 40.6964, lng: -73.9973, mapsQuery: "Brooklyn Heights Promenade", photo: "promenade" },
            { name: "Overcast? Stay anyway", area: "Brooklyn Bridge Park",
              desc: "DUMBO works in flat light. Go moody, and black and white.",
              tags: ["free"], lat: 40.7020, lng: -73.9967, mapsQuery: "Brooklyn Bridge Park Pier 1", photo: "pier1-overcast" }
          ],
          leg: { mode: "subway", text: "Walk up to High St station, A/C one stop → Fulton St, then 5 min walk", minutes: 25, km: 2.5,
                 alt: "Or walk the Brooklyn Bridge again (~40 min, stairs on Washington St near Prospect St) if today's light beats Friday's. The ferry then slides to ~10:00, still fine." }
        },
        {
          id: "sat-oculus", time: "07:50",
          name: "The Oculus + WTC station", area: "185 Greenwich St",
          desc: "No commuters on Saturday morning, so the white ribbed hall and the corridors (West Concourse, PATH hall) are nearly empty.",
          tip: "Lay the camera on the floor in the centre of the hall, pointing up, for perfect symmetry. Ultra-wide. Shoot the white corridors with a single person for scale.",
          tags: ["free", "indoor", "early", "rain-proof"],
          lat: 40.7114, lng: -74.0110, mapsQuery: "Oculus, World Trade Center, New York",
          photo: "oculus",
          alternatives: [
            { name: "Brookfield Place Winter Garden", area: "Through the West Concourse",
              desc: "Glass atrium with palm trees.",
              tags: ["free", "indoor", "rain-proof"], lat: 40.7128, lng: -74.0153, mapsQuery: "Winter Garden, Brookfield Place, New York", photo: "winter-garden" },
            { name: "Fulton Center", area: "Fulton St",
              desc: "The skylight cone: “the other oculus”.",
              tags: ["free", "indoor", "rain-proof"], lat: 40.7104, lng: -74.0079, mapsQuery: "Fulton Center, New York", photo: "fulton-center" }
          ],
          leg: { mode: "walk", text: "Across the plaza", minutes: 2, km: 0.2 }
        },
        {
          id: "sat-pools", time: "08:20",
          name: "9/11 Memorial pools", area: "World Trade Center",
          desc: "Open from 8 AM and quiet at this hour. Please be respectful: don't put anything on the names.",
          tip: "Low angle along the parapet, names in the foreground, the waterfall behind. One WTC reflected if it's wet.",
          tags: ["free"],
          lat: 40.7115, lng: -74.0132, mapsQuery: "9/11 Memorial pools, New York",
          photo: "911-pools",
          leg: { mode: "walk", text: "Nearby", minutes: 5, km: 0.3 }
        },
        {
          id: "sat-breakfast", time: "08:40", kind: "logistics",
          name: "Quick breakfast", area: "Near WTC / Brookfield Place",
          desc: "Coffee and something quick. If you're running late, eat on the ferry instead.",
          lat: 40.7127, lng: -74.0150, mapsQuery: "breakfast near Brookfield Place, New York", photo: null,
          leg: { mode: "walk", text: "Down Greenwich St / Broadway to Whitehall Terminal", minutes: 15, km: 1.2 }
        },
        {
          id: "sat-ferry", time: "09:30", approx: true,
          name: "Staten Island Ferry (free)", area: "Whitehall Terminal, 4 South St",
          desc: "Free, no ticket. Boats leave about every 30 min on Saturday mornings; take whichever is next. 25 min each way: get off at St George and take the next boat back, about 1 hour round trip. Sit on the right (starboard) side going out to pass the Statue of Liberty, front-lit in the morning.",
          tip: "70–200 mm for the Statue. On the way back, shoot the Lower Manhattan skyline from the back deck.",
          tags: ["free"],
          lat: 40.7012, lng: -74.0129, mapsQuery: "Whitehall Terminal, 4 South St, New York",
          photo: "ferry-statue",
          alternatives: [
            { name: "The Battery waterfront (if short on time)", area: "Battery Park",
              desc: "The Statue across the harbour with a long lens. 10 min.",
              tags: ["free"], lat: 40.7033, lng: -74.0170, mapsQuery: "The Battery, New York", photo: "battery" }
          ],
          leg: { mode: "subway", text: "4/5 from Bowling Green → Borough Hall, then 8 min walk", minutes: 18, km: 3 }
        },
        {
          id: "sat-bags", time: "11:00", approx: true, kind: "logistics",
          name: "Lunch + collect bags", area: "Downtown Brooklyn",
          desc: "About 2 hours spare before Newark: lunch near the hotel, or the Brooklyn Heights Promenade (10 min walk) for the skyline in daylight. The front desk holds your bags after checkout.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true
        },
        {
          id: "sat-go", time: "13:15", kind: "logistics",
          name: "Leave for Newark, 1:15 PM at the latest", area: "Downtown Brooklyn",
          desc: "Allow about 1.5 hours door to gate area.",
          lat: 40.6950, lng: -73.9830, photo: null, base: true,
          leg: { mode: "train", text: "A/C from Jay St–MetroTech → 34 St–Penn Station (~25 min), NJ Transit → Newark Liberty Int'l Airport station (~25 min, ticket includes AirTrain), AirTrain → Terminal C", minutes: 90, km: 27,
                 alt: "Or Uber: 60–90 min on a Saturday." }
        },
        {
          id: "sat-flight", time: "17:35", arriveBy: "14:45", kind: "logistics",
          name: "UA70 Newark → Amsterdam", area: "Newark Terminal C",
          desc: "Departs 5:35 PM. Be at EWR by ~2:45 PM.",
          lat: 40.6950, lng: -74.1770, mapsQuery: "Newark Liberty International Airport Terminal C",
          photo: "ewr"
        }
      ]
    }
  ],

  practical: [
    { title: "Subway: OMNY", items: [
      "No MetroCard any more. Tap the same contactless card or phone at every gate.",
      "$3.00 per ride. After 12 paid rides in 7 days the rest are free ($35 a week max), so always tap the same card."
    ]},
    { title: "Book today", items: [
      "Vessel timed climb for Friday, ~3:30 PM.",
      "9/11 Museum timed ticket (optional), Friday ~1:15 PM."
    ]},
    { title: "Airports", items: [
      "Arrive Thu: UA1332 Chicago O'Hare → LGA, lands 3:18 PM. Taxi/Uber 45–60 min, or the free Q70 bus + F train (~70 min).",
      "Leave Sat: UA70 EWR → AMS, departs 5:35 PM, Terminal C. Leave the hotel by 1:15 PM; be at EWR by ~2:45 PM.",
      "To EWR: A/C to 34 St–Penn Station, NJ Transit to Newark Liberty Int'l Airport station (AirTrain included), AirTrain to Terminal C. ~1.5 h."
    ]},
    { title: "If the weather flips", items: [
      "Friday grey at dawn: walk the bridge anyway for a moody blue hour; Saturday's DUMBO sunrise is the backup, and you can walk the bridge again from Pier 1.", "Saturday pouring: skip DUMBO, sleep in, and do the Oculus, WTC station and pools (all rain-proof), then the ferry (it has an indoor cabin).",
      "Saturday has a buffer now: back from the ferry by ~10:45, out to Newark by 1:15 PM."
    ]},
    { title: "Camera kit", items: [
      "Ultra-wide: Oculus, Vessel, Times Square.",
      "24–70 mm: most of it.",
      "70–200 mm: the Statue, DUMBO compression.",
      "Spare batteries (they drain fast in the cold) and a lens cloth (rain)."
    ]}
  ],

  photos: {
    "hero": {"alt": "The Brooklyn Bridge lit up at night, the Lower Manhattan skyline glowing behind it across the East River", "w": 1600, "h": 1067, "author": "David Fox", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Under_the_Brooklyn_bridge_at_Night.jpg"},
    "lga": {"alt": "LaGuardia Terminal B and its control tower under a clear sky, a yellow cab on the road in front", "w": 1600, "h": 1067, "author": "Tdorante10", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Grand_Central_Pkwy_td_(2022-01-14)_043_-_LaGuardia_Airport_Terminal_B_Tower.jpg"},
    "pier1-night": {"alt": "The Brooklyn Bridge and the Lower Manhattan skyline at night, reflected in the East River", "w": 1600, "h": 1135, "author": "Rhododendrites", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Brooklyn_Bridge,_Manhattan_at_night_1.jpg"},
    "domino-park": {"alt": "The Williamsburg Bridge at dusk from Domino Park, lamps and parked bikes in the foreground", "w": 1600, "h": 1200, "author": "Daniel Prostak", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Domino_Park,_Brooklyn_-_Early_Evening_View_-_Bridge_and_Bicycles.jpg"},
    "rockefeller-tree": {"alt": "Looking west through the Channel Gardens at night: lit angels along the path, the Christmas tree and 30 Rock behind", "w": 1200, "h": 1600, "author": "Daniel Dimitrov", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Rockefeller_Center_2011_Christmas_decoration_Manhattan_NYC.jpg"},
    "bryant-park": {"alt": "Bryant Park Winter Village at dusk: the rink full of skaters, market stalls and Midtown towers behind", "w": 1600, "h": 900, "author": "Kiran891", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Winter_Village_at_Bryant_Park_(December_2023)_04.jpg"},
    "top-of-the-rock": {"alt": "The Empire State Building lit up at blue hour above Midtown, seen from Top of the Rock", "w": 1600, "h": 1065, "author": "Eric Kilby from Somerville, MA, USA", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0", "source": "https://commons.wikimedia.org/wiki/File:Empire_State_Building_Glow_(20301736746).jpg"},
    "grand-central": {"alt": "Grand Central's main concourse, light pouring through the tall arched windows onto a sparse crowd", "w": 1600, "h": 1200, "author": "PCN02WPS", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Grand_Central_Terminal_Main_Concourse,_New_York,_August_2021.jpg"},
    "tiffany": {"alt": "The Tiffany & Co. flagship at Fifth Avenue and 57th Street, yellow cabs passing in front", "w": 1200, "h": 1600, "author": "David Shankbone", "license": "CC BY 2.5", "licenseUrl": "https://creativecommons.org/licenses/by/2.5", "source": "https://commons.wikimedia.org/wiki/File:TiffanyandCompanyFifthAvenue.JPG"},
    "plaza-hotel": {"alt": "The Pulitzer Fountain in winter, the Plaza Hotel's facade behind bare trees", "w": 1600, "h": 1064, "author": "Jazz Guy from New Jersey, United States", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:New_York_City_Snow_Day,_Christmas_Day_2008_(3137402444).jpg"},
    "gapstow": {"alt": "Gapstow Bridge over the Pond in deep snow, Midtown towers and the Plaza rising behind", "w": 1600, "h": 1067, "author": "King of Hearts", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Central_Park_New_York_January_2016_005.jpg"},
    "wollman": {"alt": "Wollman Rink in winter with the Central Park South skyline behind", "w": 1600, "h": 728, "author": "Diego Torres Silvestre from Sao Paulo, Brazil", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:Wollman_Rink_(89009259).jpg"},
    "bow-bridge": {"alt": "Bow Bridge low on the Lake, the twin towers of the San Remo rising above bare trees", "w": 1600, "h": 1143, "author": "Micki L. Katz", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Langham-San_Remo_Buildings.jpg"},
    "bethesda-arcade": {"alt": "Inside the Bethesda Terrace arcade: the tiled ceiling and arches framing daylight at the far end", "w": 1600, "h": 1200, "author": "Jakub Hałun", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0", "source": "https://commons.wikimedia.org/wiki/File:Bethesda_Terrace_Arcade,_Central_Park,_New_York_City,_20231002_184121.jpg"},
    "supreme-bowery": {"alt": "190 Bowery, a granite former bank building on a street corner, seen from across the road", "w": 1347, "h": 1600, "author": "Jim.henderson (crop: Beyond My Ken)", "license": "Public domain", "licenseUrl": "https://commons.wikimedia.org/wiki/File:Germania_190_Bowery_jeh_crop.JPG", "source": "https://commons.wikimedia.org/wiki/File:Germania_190_Bowery_jeh_crop.JPG"},
    "chinatown": {"alt": "Mott Street in Chinatown at night, strung with festive lights", "w": 1600, "h": 1067, "author": "MusikAnimal", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Mott_Street_Chinatown_Manhattan_at_night_2.JPG"},
    "911-museum": {"alt": "The 9/11 Memorial plaza, its trees and the museum pavilion among Lower Manhattan towers", "w": 1600, "h": 1067, "author": "Paul Sableman", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:9-11_Memorial_(37460517090).jpg"},
    "high-line": {"alt": "The High Line in early spring: wooden loungers, dry grasses and Chelsea buildings", "w": 1600, "h": 1200, "author": "Crocodiletiger~commonswiki", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:New_York%27s_High_Line_in_March_2025_28_seating_and_planting.jpg"},
    "chelsea-market": {"alt": "Chelsea Market's old industrial ceiling with a hanging clock and skylights", "w": 1600, "h": 1067, "author": "Christine Zenino from Chicago, US", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:Chelsea_Market_(7253423292).jpg"},
    "vessel": {"alt": "The Vessel, a honeycomb of copper-coloured stairs, in the Hudson Yards plaza on a clear day", "w": 1600, "h": 1200, "author": "Epicgenius", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Hudson_Yards_Plaza_March_2019_18.jpg"},
    "edge": {"alt": "30 Hudson Yards with the Edge observation deck jutting out near the top", "w": 1600, "h": 1067, "author": "Larry D. Moore", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0", "source": "https://commons.wikimedia.org/wiki/File:Edge_from_One_Vanderbilt_New_York_2022.jpg"},
    "summit": {"alt": "One Vanderbilt's tapering glass tower rising above Midtown", "w": 1067, "h": 1600, "author": "Percival Kestreltail", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:One_Vanderbilt_April_2023.jpg"},
    "hudson-yards-lights": {"alt": "The Vessel glowing gold in a snowstorm, holiday lights and lit trees at its base", "w": 1600, "h": 1068, "author": "Anthony Quintano from Mount Laurel, United States", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:Hudson_Yards_The_Vessel_Snowstorm_December_2020_(50732620658).jpg"},
    "times-square-rain": {"alt": "Times Square on a wet night, neon and screens reflected in the street", "w": 1600, "h": 1067, "author": "Kenny Louie from Vancouver, Canada", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:Wet_Times_Square_(2504151897).jpg"},
    "washington-st": {"alt": "Washington Street in DUMBO: the Manhattan Bridge framed between brick warehouses above the cobblestones", "w": 1600, "h": 900, "author": "Redd Angelo", "license": "CC0", "licenseUrl": "http://creativecommons.org/publicdomain/zero/1.0/deed.en", "source": "https://commons.wikimedia.org/wiki/File:Manhattan_through_Dumbo_(Unsplash).jpg"},
    "pebble-beach": {"alt": "The Brooklyn and Manhattan bridges at night, seen from the East River off DUMBO", "w": 1600, "h": 959, "author": "Andre Carrotflower", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Brooklyn_and_Manhattan_bridges_as_seen_from_East_River_Ferry_approaching_DUMBO,_Brooklyn,_New_York_-_20221123.jpg"},
    "pier1-sunrise": {"alt": "The Brooklyn Bridge and the Lower Manhattan skyline under a burning orange sky, the river smoothed by a long exposure", "w": 1600, "h": 873, "author": "Chris Davies", "license": "CC BY 3.0", "licenseUrl": "https://creativecommons.org/licenses/by/3.0", "source": "https://commons.wikimedia.org/wiki/File:Incendiary_(217948713).jpeg"},
    "pier1-overcast": {"alt": "The Lower Manhattan skyline under a heavy grey sky from Pier 1, a ferry crossing the river", "w": 1600, "h": 1067, "author": "Tdorante10", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Brooklyn_Bridge_Park_td_(2019-08-23)_055_-_Pier_1,_Lower_Manhattan,_NYC_Ferry.jpg"},
    "promenade": {"alt": "The Lower Manhattan skyline across the East River from the Brooklyn Heights Promenade", "w": 1600, "h": 1200, "author": "Kidfly182", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Brooklyn_Heights_Promenade_December_2021_003.jpg"},
    "brooklyn-bridge": {"alt": "The Brooklyn Bridge walkway, its web of cables leading to a stone tower", "w": 1600, "h": 1068, "author": "Arild Vågen", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Brooklyn_Bridge_August_2017_03.jpg"},
    "manhattan-bridge-walk": {"alt": "The Manhattan Bridge walkway, a long path between a chain-link fence and the steel truss", "w": 1600, "h": 1200, "author": "HelveticaFanatic", "license": "CC BY-SA 2.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/2.0", "source": "https://commons.wikimedia.org/wiki/File:Manhattan_Bridge_pedestrian_walkway_vc.jpg"},
    "oculus": {"alt": "Inside the Oculus: white steel ribs rising to a skylight over an almost empty marble floor", "w": 1600, "h": 1067, "author": "Anthony Quintano", "license": "CC BY 2.0", "licenseUrl": "https://creativecommons.org/licenses/by/2.0", "source": "https://commons.wikimedia.org/wiki/File:Oculus_World_Trade_Center_-_August_18_2016.jpg"},
    "winter-garden": {"alt": "Palm trees under the arched glass roof of the Winter Garden at Brookfield Place", "w": 1600, "h": 719, "author": "Kidfly182", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0", "source": "https://commons.wikimedia.org/wiki/File:Winter_Garden_Atrium_185.jpg"},
    "fulton-center": {"alt": "The Fulton Center skylight: a cone of diamond-shaped panels around a round opening", "w": 1600, "h": 1067, "author": "Tdorante10", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Fulton_Ctr_td_(2018-3-22)_23_-_Oculus.jpg"},
    "911-pools": {"alt": "The North Pool of the 9/11 Memorial, water falling into the central void, trees and towers behind", "w": 1600, "h": 1067, "author": "Christian David", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:North_reflecting_pool_of_the_National_September_11_Memorial,_New_York_City.jpg"},
    "ferry-statue": {"alt": "The Statue of Liberty on Liberty Island, seen from the water on a clear day", "w": 1600, "h": 1200, "author": "AviaWiki", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:Statue_of_Liberty_from_Staten_Island_ferry_(3).jpg"},
    "battery": {"alt": "The Statue of Liberty small on the horizon across the harbour, seen over the Battery railings at golden hour", "w": 1600, "h": 1108, "author": "Tiraspolsky", "license": "CC BY 4.0", "licenseUrl": "https://creativecommons.org/licenses/by/4.0", "source": "https://commons.wikimedia.org/wiki/File:Statue_of_liberty._View_from_Battery_Park.jpg"},
    "ewr": {"alt": "A bright gate concourse in Newark's Terminal C, travellers with luggage under long skylights", "w": 1600, "h": 1200, "author": "Famartin", "license": "CC BY-SA 4.0", "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0", "source": "https://commons.wikimedia.org/wiki/File:2015-04-13_19_12_52_Interior_of_a_gate_concourse_at_Terminal_C_of_Newark_Liberty_International_Airport_in_Newark,_New_Jersey.jpg"}
  }
};
