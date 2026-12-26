#!/usr/bin/env python3
"""
Builds the unified GOA & INDIA NOW dataset (data/seed_data.json):
- Preserves all 34 existing Goa places/parties/cafes with verified Instagram handles
- Adds 58 iconic destinations, cafes, and nightlife spots covering ALL 28 Indian States & 8 Union Territories
- Embeds a verified 36 State/UT + Incredible India official Instagram Tourism directory
- Adds iconic nationwide winter/NYE events & travel advisories
"""

from __future__ import annotations

import json
import urllib.parse
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_PATH = ROOT / "data" / "seed_data.json"

# Verified official tourism Instagram handles across all 28 States + 8 UTs (+ Incredible India)
STATE_TOURISM = [
    {"name": "Andhra Pradesh", "kind": "State", "zone": "south", "handle": "aptourismofficial", "verified_note": "Official state tourism handle", "tag": "AndhraPradeshTourism"},
    {"name": "Arunachal Pradesh", "kind": "State", "zone": "northeast", "handle": "arunachaltsm", "verified_note": "Arunachal Tourism Official", "tag": "ArunachalPradesh"},
    {"name": "Assam", "kind": "State", "zone": "northeast", "handle": "assamtourism_official", "verified_note": "Official state tourism handle", "tag": "AwesomeAssam"},
    {"name": "Bihar", "kind": "State", "zone": "east", "handle": "tourismbihargov", "verified_note": "Official Bihar Tourism handle", "tag": "BlissfulBihar"},
    {"name": "Chhattisgarh", "kind": "State", "zone": "central", "handle": "incredibleindia", "verified_note": "National hub (use #GoChhattisgarh)", "tag": "GoChhattisgarh"},
    {"name": "Goa", "kind": "State", "zone": "goa", "handle": "goatourism", "verified_note": "GTDC official tourism handle", "tag": "GoaTourism"},
    {"name": "Gujarat", "kind": "State", "zone": "west", "handle": "gujarattourism", "verified_note": "Official Gujarat Tourism handle", "tag": "GujaratTourism"},
    {"name": "Haryana", "kind": "State", "zone": "north", "handle": "haryanatourism.official", "verified_note": "Official Haryana Tourism handle", "tag": "HaryanaTourism"},
    {"name": "Himachal Pradesh", "kind": "State", "zone": "north", "handle": "himachaltourism", "verified_note": "Official state tourism handle", "tag": "HimachalPradesh"},
    {"name": "Jharkhand", "kind": "State", "zone": "east", "handle": "jharkhandtourism", "verified_note": "Official Jharkhand Tourism handle", "tag": "JharkhandTourism"},
    {"name": "Karnataka", "kind": "State", "zone": "south", "handle": "karnatakatourism", "verified_note": "One State, Many Worlds", "tag": "KarnatakaTourism"},
    {"name": "Kerala", "kind": "State", "zone": "south", "handle": "keralatourism", "verified_note": "God's Own Country", "tag": "KeralaTourism"},
    {"name": "Madhya Pradesh", "kind": "State", "zone": "central", "handle": "mptourism", "verified_note": "Heart of Incredible India", "tag": "MPTourism"},
    {"name": "Maharashtra", "kind": "State", "zone": "west", "handle": "maharashtratourism", "verified_note": "Official MTDC handle", "tag": "MaharashtraUnlimited"},
    {"name": "Manipur", "kind": "State", "zone": "northeast", "handle": "manipurtourism", "verified_note": "Official Manipur Tourism handle", "tag": "ManipurTourism"},
    {"name": "Meghalaya", "kind": "State", "zone": "northeast", "handle": "meghalayatourism", "verified_note": "Official Meghalaya Tourism handle", "tag": "MeghalayaTourism"},
    {"name": "Mizoram", "kind": "State", "zone": "northeast", "handle": "mizoramtourism", "verified_note": "Official Mizoram Tourism handle", "tag": "MizoramTourism"},
    {"name": "Nagaland", "kind": "State", "zone": "northeast", "handle": "nagalandtourism", "verified_note": "Land of Festivals", "tag": "NagalandTourism"},
    {"name": "Odisha", "kind": "State", "zone": "east", "handle": "odishatourism_", "verified_note": "India's Best Kept Secret", "tag": "OdishaTourism"},
    {"name": "Punjab", "kind": "State", "zone": "north", "handle": "punjabtourism_", "verified_note": "Official Punjab Tourism handle", "tag": "PunjabTourism"},
    {"name": "Rajasthan", "kind": "State", "zone": "north", "handle": "rajasthan_tourism", "verified_note": "Official Rajasthan Tourism handle", "tag": "RajasthanTourism"},
    {"name": "Sikkim", "kind": "State", "zone": "northeast", "handle": "tourism_sikkim", "verified_note": "Official Sikkim Tourism handle", "tag": "SikkimTourism"},
    {"name": "Tamil Nadu", "kind": "State", "zone": "south", "handle": "tntourismofficial", "verified_note": "Enchanting Tamil Nadu", "tag": "TamilNaduTourism"},
    {"name": "Telangana", "kind": "State", "zone": "south", "handle": "t_tourism", "verified_note": "Official Telangana Tourism handle", "tag": "TelanganaTourism"},
    {"name": "Tripura", "kind": "State", "zone": "northeast", "handle": "tripuratourism", "verified_note": "Official Tripura Tourism handle", "tag": "TripuraTourism"},
    {"name": "Uttar Pradesh", "kind": "State", "zone": "north", "handle": "uttarpradeshtourism", "verified_note": "Official UP Tourism handle", "tag": "UPTourism"},
    {"name": "Uttarakhand", "kind": "State", "zone": "north", "handle": "uttarakhand_tourismofficial", "verified_note": "Simply Heaven", "tag": "UttarakhandTourism"},
    {"name": "West Bengal", "kind": "State", "zone": "east", "handle": "wbtourismofficial", "verified_note": "Experience Bengal", "tag": "ExperienceBengal"},
    {"name": "Andaman & Nicobar", "kind": "UT", "zone": "islands", "handle": "visitandamans", "verified_note": "A&N Directorate of Tourism", "tag": "AndamanIslands"},
    {"name": "Chandigarh", "kind": "UT", "zone": "north", "handle": "chandigarhtourism", "verified_note": "Official Chandigarh Tourism handle", "tag": "ChandigarhTourism"},
    {"name": "Dadra & Nagar Haveli and Daman & Diu", "kind": "UT", "zone": "west", "handle": "incredibleindia", "verified_note": "Official portal: dnhddtourism.in", "tag": "DiuTourism"},
    {"name": "Delhi", "kind": "UT", "zone": "north", "handle": "delhitourism.official", "verified_note": "Official Delhi Tourism handle", "tag": "DelhiTourism"},
    {"name": "Jammu & Kashmir", "kind": "UT", "zone": "north", "handle": "jktourismofficial", "verified_note": "Official J&K Tourism handle", "tag": "KashmirTourism"},
    {"name": "Ladakh", "kind": "UT", "zone": "north", "handle": "lehladakhtourism", "verified_note": "Official Leh Ladakh Tourism handle", "tag": "LadakhTourism"},
    {"name": "Lakshadweep", "kind": "UT", "zone": "islands", "handle": "lakshadweeptourism", "verified_note": "Official Lakshadweep Tourism handle", "tag": "Lakshadweep"},
    {"name": "Puducherry", "kind": "UT", "zone": "south", "handle": "puducherry_tourism", "verified_note": "Give Time a Break", "tag": "PuducherryTourism"},
]

STATE_MAP = {s["name"]: s for s in STATE_TOURISM}

# Verified venue Instagram handles for Goa spots
GOA_VENUE_IG = {
    "hilltop-vagator": ("hilltopgoa", "official_venue", "HillTopGoa"),
    "thalassa-ashwem": ("thalassabeachgoa", "official_venue", "ThalassaGoa"),
    "raeeth-vagator": ("raeethgoa", "official_venue", "RaeethGoa"),
    "chronicle-vagator": ("chroniclegoa", "official_venue", "ChronicleGoa"),
    "curlies-anjuna": ("goacurlies", "official_venue", "CurliesAnjuna"),
    "shiva-valley-anjuna": ("shivavalleyofficial", "official_venue", "ShivaValleyGoa"),
    "salud-vagator": ("saludgoa", "official_venue", "SaludGoa"),
    "9bar-vagator": ("9bar.goa", "official_venue", "9BarGoa"),
    "club-cubana-arpora": ("goatourism", "official_board", "ClubCubanaGoa"),
    "soro-assagao": ("sorothevillagepub", "official_venue", "SoroAssagao"),
    "leopard-valley-south": ("leopardvalleygoa", "official_venue", "LeopardValleyGoa"),
    "eva-cafe-anjuna": ("evacafegoa", "official_venue", "EvaCafeGoa"),
    "artjuna-anjuna": ("artjunagoa", "official_venue", "ArtjunaGoa"),
    "baba-au-rhum-anjuna": ("babaaurhum", "official_venue", "BabaAuRhumGoa"),
    "gshot-assagao": ("gshotcoffeeroasters", "official_venue", "GShotCoffee"),
    "mojigao-assagao": ("mojigao", "official_venue", "Mojigao"),
    "villa-blanche-assagao": ("goatourism", "official_board", "VillaBlancheGoa"),
    "titlie-vagator": ("titliegoa", "official_venue", "TitlieGoa"),
    "rice-mill-morjim": ("thericemill", "official_venue", "TheRiceMillMorjim"),
    "zest-palolem": ("goatourism", "official_board", "ZestCafePalolem"),
    "kanvas-palolem": ("goatourism", "official_board", "KanvasPalolem"),
    "palm-forest-palolem": ("goatourism", "official_board", "PalmForestPalolem"),
    "chapora-fort": ("goatourism", "official_board", "ChaporaFort"),
    "aguada-fort": ("goatourism", "official_board", "FortAguada"),
    "fontainhas-panaji": ("goatourism", "official_board", "FontainhasGoa"),
    "basilica-bom-jesus": ("goatourism", "official_board", "BasilicaOfBomJesus"),
    "divar-island": ("goatourism", "official_board", "DivarIsland"),
    "dudhsagar-falls": ("goatourism", "official_board", "DudhsagarFalls"),
    "arambol-sweet-lake": ("goatourism", "official_board", "ArambolBeach"),
    "palolem-beach": ("goatourism", "official_board", "PalolemBeach"),
    "cola-beach-lagoon": ("goatourism", "official_board", "ColaBeachGoa"),
    "cabo-de-rama": ("goatourism", "official_board", "CaboDeRama"),
    "arpora-saturday-market": ("goatourism", "official_board", "ArporaNightMarket"),
    "anjuna-wednesday-flea": ("goatourism", "official_board", "AnjunaFleaMarket"),
}


def make_ig(handle: str, kind: str, tag: str, state_name: str) -> dict:
    clean = handle.lstrip("@")
    board = STATE_MAP.get(state_name, {}).get("handle", "incredibleindia")
    return {
        "handle": clean,
        "url": f"https://www.instagram.com/{clean}/",
        "kind": kind,  # official_venue | official_board
        "hashtag": tag.lstrip("#"),
        "hashtag_url": f"https://www.instagram.com/explore/tags/{tag.lstrip('#').lower()}/",
        "board_handle": board,
        "board_url": f"https://www.instagram.com/{board}/",
    }


def make_place(
    pid: str,
    name: str,
    category: str,
    subcategory: str,
    state: str,
    area: str,
    lat: float,
    lng: float,
    image: str,
    price_tier: str,
    rating: float,
    hours_range: tuple[str, str],
    schedule_note: str,
    best_window: str,
    peak_hours: list[int],
    tags: list[str],
    vibe_summary: str,
    insider_tip: str,
    tag_ig: str,
    venue_handle: str | None = None,
    baseline_crowd: int = 58,
    wait_mins_base: int = 5,
    is_24h: bool = False,
    wifi: str | None = None,
    dress_code: str | None = None,
    entry_note: str | None = None,
) -> dict:
    sinfo = STATE_MAP[state]
    ig_handle = venue_handle or sinfo["handle"]
    ig_kind = "official_venue" if venue_handle else "official_board"
    obj = {
        "id": pid,
        "name": name,
        "category": category,
        "subcategory": subcategory,
        "state": state,
        "region": sinfo["zone"],
        "goa_subregion": None,
        "area": area,
        "lat": lat,
        "lng": lng,
        "image": image,
        "price_tier": price_tier,
        "rating": rating,
        "hours": {
            "default": [hours_range[0], hours_range[1]],
            "is_24h": is_24h,
            "schedule_note": schedule_note,
        },
        "best_window": best_window,
        "peak_hours": peak_hours,
        "tags": tags,
        "vibe_summary": vibe_summary,
        "insider_tip": insider_tip,
        "baseline_crowd": baseline_crowd,
        "wait_mins_base": wait_mins_base,
        "instagram": make_ig(ig_handle, ig_kind, tag_ig, state),
        "external_links": {
            "maps": f"https://www.google.com/maps/search/?api=1&query={lat},{lng}",
            "search": f"https://www.google.com/search?q={urllib.parse.quote(name + ' ' + state + ' travel live info')}",
        },
    }
    if wifi:
        obj["wifi"] = wifi
    if dress_code:
        obj["dress_code"] = dress_code
    if entry_note:
        obj["entry_note"] = entry_note
    return obj


def build_india_places() -> list[dict]:
    return [
        # --- NORTH INDIA & HIMALAYAS ---
        make_place(
            "taj-mahal-agra", "Taj Mahal", "place", "UNESCO Wonder", "Uttar Pradesh", "Agra",
            27.1751, 78.0421, "/assets/india-taj.jpg", "$$", 4.9, ("06:00", "18:30"),
            "Open sunrise to sunset · Closed Fridays", "6:00 AM – 8:30 AM", [8, 16],
            ["UNESCO", "Sunrise", "Iconic", "Architecture"],
            "Marble symphony glowing pink at dawn along the Yamuna—India's most celebrated architectural masterpiece.",
            "Enter via the East Gate at 5:45 AM for shortest lines; book the official ASI ticket online beforehand. Closed on Fridays.",
            "TajMahal", baseline_crowd=79, wait_mins_base=20,
        ),
        make_place(
            "varanasi-ghats", "Dashashwamedh Ghat & Ganga Aarti", "place", "Spiritual Heritage", "Uttar Pradesh", "Varanasi",
            25.3069, 83.0104, "/assets/india-varanasi.jpg", "Free", 4.8, ("00:00", "23:59"),
            "Open 24h · Evening Ganga Aarti ~6:00 PM IST in winter", "5:30 PM – 7:15 PM", [17, 20],
            ["Ganga Aarti", "Heritage", "Photography", "Evening"],
            "Centuries-old sandstone steps humming with temple bells, glowing brass lamps, and shimmering marigold diyas over the Ganges.",
            "Take a wooden rowboat from Assi Ghat around 5:00 PM to view the twilight Aarti from the water without the terrace crush.",
            "VaranasiGhats", baseline_crowd=82, wait_mins_base=10, is_24h=True,
        ),
        make_place(
            "jaipur-amber-hawa", "Amber Fort & Hawa Mahal", "place", "Royal Palaces", "Rajasthan", "Jaipur",
            26.9855, 75.8513, "/assets/goa-fort.jpg", "$", 4.8, ("08:00", "17:30"),
            "Open daily · Light & sound show after sunset", "8:30 AM – 11:00 AM", [10, 15],
            ["Royal Fort", "Pink City", "Sunset", "Architecture"],
            "Honey-gold hilltop Rajput fortress overlooking Maota Lake paired with Jaipur's iconic breezy honeycomb palace.",
            "Explore Amber early, then grab rooftop rose chai across from Hawa Mahal right at golden hour.",
            "JaipurRajasthan", baseline_crowd=72, wait_mins_base=15,
        ),
        make_place(
            "tapri-jaipur", "Tapri – The Tea House", "cafe", "Heritage Tea Cafe", "Rajasthan", "Jaipur",
            26.9056, 75.7980, "/assets/goa-cafe.jpg", "$$", 4.7, ("07:30", "22:00"),
            "Open daily · Rooftop overlooking Central Park", "4:30 PM – 7:00 PM", [17, 20],
            ["Chai", "Rooftop", "Jaipur Classic", "Sunset"],
            "Jaipur's beloved contemporary tea house famous for cutting chai, tadka maggi, and warm breezy views over Central Park.",
            "Expect a short waitlist on winter weekends; the terrace seating around sunset is worth it.",
            "TapriCentral", venue_handle="tapri_theteahouse", baseline_crowd=74, wait_mins_base=15, wifi="Moderate",
        ),
        make_place(
            "udaipur-pichola", "Lake Pichola & City Palace", "place", "Lake City", "Rajasthan", "Udaipur",
            24.5764, 73.6835, "/assets/goa-palolem.jpg", "$$", 4.9, ("09:30", "17:30"),
            "Palace 9:30 AM–5:30 PM · Sunset boats till 6:30 PM", "4:00 PM – 6:30 PM", [16, 19],
            ["Sunset", "Lakeside", "Palace", "Romantic"],
            "White marble palaces shimmering across calm Aravalli-framed waters—arguably India's most atmospheric sunset boat ride.",
            "Board the late-afternoon boat from Rameshwar Ghat, then walk Ambrai Ghat as palace lights switch on.",
            "Udaipur", baseline_crowd=66, wait_mins_base=12,
        ),
        make_place(
            "jaisalmer-dunes", "Jaisalmer Fort & Sam Sand Dunes", "place", "Thar Desert", "Rajasthan", "Jaisalmer",
            26.9124, 70.9127, "/assets/hero-goa-sunset.jpg", "$$", 4.8, ("00:00", "23:59"),
            "Living golden fort open 24h · Peak winter desert season", "4:00 PM – 6:30 PM", [16, 20],
            ["Desert", "Stargazing", "Golden Fort", "Winter Peak"],
            "A living honey-sandstone citadel rising out of the Thar Desert paired with amber dunes and starry winter nights.",
            "Late December nights dip near 7°C in the dunes—pack layers and seek quieter dunes around Khuri over crowded main camps.",
            "Jaisalmer", baseline_crowd=58, wait_mins_base=5, is_24h=True,
        ),
        make_place(
            "pangong-ladakh", "Pangong Tso & Nubra Valley", "place", "High-Altitude Lake", "Ladakh", "Leh",
            33.7595, 78.6674, "/assets/india-himalayas.jpg", "$$", 4.9, ("07:00", "18:00"),
            "Permits required · Dec–Feb frozen lake expedition season", "9:00 AM – 3:00 PM", [11, 14],
            ["Himalayas", "High Altitude", "Photography", "Adventure"],
            "Electric cobalt glacial lake perched at 4,225m surrounded by bare sunlit Himalayan giants and fluttering prayer flags.",
            "Acclimatize 48h in Leh first. In December temperatures drop sharply below freezing—carry heavy thermals & offline maps.",
            "PangongLake", baseline_crowd=24, wait_mins_base=0,
        ),
        make_place(
            "dal-lake-srinagar", "Dal Lake & Gulmarg Gondola", "place", "Valley & Alpine", "Jammu & Kashmir", "Srinagar / Gulmarg",
            34.1136, 74.8726, "/assets/india-himalayas.jpg", "$$", 4.9, ("06:30", "19:00"),
            "Shikaras active dawn–dusk · Gulmarg snow skiing open in winter", "7:00 AM – 10:00 AM", [10, 16],
            ["Shikara", "Snow", "Houseboats", "Winter Peak"],
            "Misty lotus-lined Dal Lake shikaras paired with world-class Himalayan powder runs up the Gulmarg Gondola.",
            "Book Gulmarg Gondola Phase 1 & 2 tickets weeks ahead for late-December snow week.",
            "DalLakeKashmir", baseline_crowd=63, wait_mins_base=15,
        ),
        make_place(
            "manali-solang", "Manali Old Town & Solang Valley", "place", "Alpine Escape", "Himachal Pradesh", "Manali",
            32.2432, 77.1892, "/assets/india-himalayas.jpg", "$$", 4.7, ("08:00", "18:30"),
            "Active all day · Winter snowfall peaks late Dec–Jan", "10:00 AM – 4:00 PM", [11, 16],
            ["Mountains", "Snow", "Cafes", "Backpacker"],
            "Cedar-scented mountain lanes, wooden temples, crackling cafe stoves, and snow-draped peaks framing the Beas Valley.",
            "Check Rohtang/Atal Tunnel road advisories in the morning after fresh snowfall.",
            "OldManali", baseline_crowd=74, wait_mins_base=15,
        ),
        make_place(
            "johnsons-manali", "Johnson’s Cafe", "cafe", "Alpine Lodge Cafe", "Himachal Pradesh", "Manali",
            32.2498, 77.1858, "/assets/goa-cafe.jpg", "$$$", 4.6, ("09:00", "23:00"),
            "Open daily · Warm orchard dining & live evenings", "6:00 PM – 9:30 PM", [19, 22],
            ["Fresh Trout", "Mountain View", "Live Music", "Cozy"],
            "A Manali classic famed for pan-seared Himalayan trout, crackling bonfires, and warm Old Manali hospitality.",
            "Call ahead for fireplace seating on chilly December nights.",
            "JohnsonsCafeManali", venue_handle="johnsonscafemanali", baseline_crowd=68, wait_mins_base=15, wifi="Good",
        ),
        make_place(
            "kasol-parvati", "Kasol & Tosh (Parvati Valley)", "place", "Mountain Village", "Himachal Pradesh", "Kullu",
            32.0100, 77.3150, "/assets/india-himalayas.jpg", "$", 4.7, ("00:00", "23:59"),
            "Open 24h · Cozy riverside bakeries open ~8 AM–10 PM", "9:00 AM – 4:30 PM", [12, 16],
            ["Himalayas", "Trekking", "Boho", "River"],
            "Pine-lined turquoise river valley known for Israeli bakeries, Kheerganga treks, and laid-back Himalayan chill.",
            "Tosh sits higher up with dramatic snow views—wear sturdy waterproof boots on icy morning trails.",
            "ParvatiValley", is_24h=True, baseline_crowd=52, wait_mins_base=0,
        ),
        make_place(
            "rishikesh-triveni", "Rishikesh & Laxman Jhula", "place", "Yoga & River", "Uttarakhand", "Rishikesh",
            30.1258, 78.3292, "/assets/india-varanasi.jpg", "Free", 4.8, ("00:00", "23:59"),
            "Evening Triveni Ghat Aarti ~5:45 PM · Cafes open till 10:30 PM", "4:30 PM – 7:00 PM", [17, 19],
            ["Yoga", "Ganga Aarti", "Rafting", "Cafes"],
            "Emerald Himalayan Ganges rushing past suspension bridges, rooftop yoga shalas, and soulful sunset river aartis.",
            "Stay in Tapovan for breezy river-view cafes and quick access to morning rafting launches.",
            "Rishikesh", is_24h=True, baseline_crowd=64, wait_mins_base=5,
        ),
        make_place(
            "nainital-lake", "Nainital Lake & Mall Road", "place", "Hill Station", "Uttarakhand", "Nainital",
            29.3803, 79.4636, "/assets/india-himalayas.jpg", "$$", 4.6, ("06:00", "21:00"),
            "Boats 7 AM–6 PM · Winter mist & views", "3:30 PM – 6:30 PM", [16, 19],
            ["Lake", "Hill Station", "Ropeway", "Family"],
            "Pear-shaped emerald mountain lake cradled in oak-covered Kumaon hills with a lively lakeside promenade.",
            "Ride the Snow View cable car on crisp early winter mornings for unobstructed Nanda Devi peaks.",
            "Nainital", baseline_crowd=55, wait_mins_base=10,
        ),
        make_place(
            "golden-temple-amritsar", "Golden Temple (Sri Harmandir Sahib)", "place", "Sacred Heritage", "Punjab", "Amritsar",
            31.6200, 74.8765, "/assets/india-taj.jpg", "Free", 5.0, ("00:00", "23:59"),
            "Open 24h · Serene Palki Sahib ceremony night & dawn", "4:30 AM – 6:30 AM or 8 PM", [18, 22],
            ["Iconic", "24 Hours", "Spiritual", "Langar"],
            "Luminous gilded sanctum floating atop the Amrit Sarovar—one of the most peaceful, welcoming places on earth.",
            "Cover your head and walk barefoot cleanly on the marble parikrama; experience the community langar kitchen.",
            "GoldenTempleAmritsar", is_24h=True, baseline_crowd=76, wait_mins_base=12,
        ),
        make_place(
            "delhi-humayun", "Humayun’s Tomb & India Gate", "place", "Capital Heritage", "Delhi", "New Delhi",
            28.5933, 77.2507, "/assets/india-taj.jpg", "$", 4.8, ("06:00", "18:00"),
            "Tomb sunrise–sunset · Kartavya Path open late evening", "7:30 AM – 10:00 AM", [16, 18],
            ["UNESCO", "Mughal Gardens", "Photography", "City"],
            "Red sandstone and marble garden-tomb that inspired the Taj Mahal, flanked by Sunder Nursery's restored lakes.",
            "Walk straight next door into Sunder Nursery right afterward for coffee and sunlit heritage lawns.",
            "HumayunsTomb", baseline_crowd=59, wait_mins_base=10,
        ),
        make_place(
            "hauz-khas-social", "Hauz Khas Social", "party", "Lakeside Pub & Club", "Delhi", "Hauz Khas Village",
            28.5535, 77.1945, "/assets/goa-party.jpg", "$$$", 4.5, ("12:00", "01:00"),
            "Day coworking loft turning into packed DJ floor past 9 PM", "9:30 PM – 12:30 AM", [21, 0],
            ["Nightlife", "Cocktails", "Live DJ", "Lake View"],
            "Delhi's cult creative hub pairing ruined medieval fort views and Hauz Khas Lake with electric late-night DJ nights.",
            "Go pre-8 PM for rooftop lake views and craft cocktails before the weekend queue peaks.",
            "SocialOffline", venue_handle="socialoffline", baseline_crowd=78, wait_mins_base=18, dress_code="Smart casual",
        ),
        make_place(
            "chandigarh-rock-garden", "Rock Garden & Sukhna Lake", "place", "Art & Urban Lake", "Chandigarh", "Chandigarh",
            30.7525, 76.8101, "/assets/goa-fontainhas.jpg", "$", 4.7, ("09:00", "18:00"),
            "Rock Garden 9 AM–6 PM · Sukhna promenade dawn–late", "4:00 PM – 6:30 PM", [16, 18],
            ["Architecture", "Art", "Quiet", "Sunset"],
            "Nek Chand's astonishing 40-acre recycled sculpture labyrinth paired with tranquil sunset walks around Sukhna Lake.",
            "Start at the Rock Garden around 3:30 PM, then stroll two minutes down to Sukhna for golden winter reflections.",
            "Chandigarh", baseline_crowd=51, wait_mins_base=5,
        ),
        make_place(
            "haryana-kurukshetra", "Brahma Sarovar & CyberHub", "place", "Heritage & Nightlife Hub", "Haryana", "Kurukshetra / Gurugram",
            29.9695, 76.8783, "/assets/india-varanasi.jpg", "Free", 4.6, ("05:00", "21:30"),
            "Sacred reservoir open all day · Evening illumination", "5:30 PM – 7:30 PM", [17, 19],
            ["Sacred Water", "Sunset", "History", "Quiet"],
            "Monumental mirror-calm bathing tank steeped in Mahabharata heritage, illuminated nightly with glowing lamp reflections.",
            "Pair a Haryana cultural swing with Gurugram's DLF CyberHub if chasing modern rooftop dining and breweries.",
            "BrahmaSarovar", baseline_crowd=44, wait_mins_base=0,
        ),

        # --- WEST INDIA ---
        make_place(
            "mumbai-marine-drive", "Marine Drive & Gateway of India", "place", "Coastal Promenade", "Maharashtra", "Mumbai",
            18.9432, 72.8235, "/assets/hero-goa-sunset.jpg", "Free", 4.8, ("00:00", "23:59"),
            "Open 24h · Queen's Necklace glows after 6:30 PM", "5:45 PM – 11:00 PM", [18, 22],
            ["Sunset", "Art Deco", "Sea Breeze", "Iconic"],
            "Sweeping 3.6 km Art Deco sea curve glowing golden over the Arabian Sea—Mumbai's unbeatable late-night hangout.",
            "Stroll north from Nariman Point at dusk, then detour into Kala Ghoda or Colaba for dinner.",
            "MarineDriveMumbai", is_24h=True, baseline_crowd=77, wait_mins_base=0,
        ),
        make_place(
            "bastian-mumbai", "Bastian – At The Top", "party", "Skyline Supper Club", "Maharashtra", "Dadar West, Mumbai",
            19.0195, 72.8427, "/assets/goa-party.jpg", "$$$$", 4.6, ("19:00", "01:30"),
            "Dinner & late-night cocktail club · Reservations essential", "10:00 PM – 1:15 AM", [22, 1],
            ["Luxury", "Rooftop", "Cocktails", "DJ Nights"],
            "48th-floor sky-high spectacle mixing panoramic Mumbai skyline views, indulgent seafood plates, and electric DJ sets.",
            "Lock tables weeks ahead for festive weekends; strict smart-glam dress code enforced.",
            "BastianMumbai", venue_handle="bastianmumbai", baseline_crowd=86, wait_mins_base=25, dress_code="Upscale / Smart Glam",
        ),
        make_place(
            "subko-mumbai", "Subko Specialty Coffee Roasters", "cafe", "Craft Roastery", "Maharashtra", "Bandra West, Mumbai",
            19.0544, 72.8295, "/assets/goa-cafe.jpg", "$$$", 4.7, ("08:00", "22:00"),
            "Open daily · Specialty cacao, coffee & sourdough", "9:00 AM – 12:30 PM", [10, 16],
            ["Specialty Coffee", "Craft Cacao", "Bakery", "Bandra"],
            "India's celebrated design-forward roastery champions single-origin Indian coffee, craft cacao, and flaky pastries.",
            "Pick up a tin of South Indian filter-inspired cold brew or limited-edition micro-lot beans.",
            "SubkoCoffee", venue_handle="subkocoffee", baseline_crowd=69, wait_mins_base=10, wifi="Good",
        ),
        make_place(
            "leopold-mumbai", "Leopold Cafe & Bar", "cafe", "Historic Irani Bar", "Maharashtra", "Colaba, Mumbai",
            18.9219, 72.8316, "/assets/goa-cafe.jpg", "$$", 4.5, ("07:30", "00:00"),
            "Open daily · Buzzing Colaba Causeway landmark since 1871", "5:00 PM – 10:00 PM", [19, 22],
            ["Heritage", "Colaba", "All-Day", "Classic"],
            "Legendary 1871 Irani cafe pulsing with backpackers, locals, cold beer towers, and lively Bombay nostalgia.",
            "Ideal post-walk stop right off Colaba Causeway before catching twilight near the Gateway.",
            "LeopoldCafeMumbai", venue_handle="leopoldcafemumbai", baseline_crowd=74, wait_mins_base=10, wifi="Moderate",
        ),
        make_place(
            "ajanta-ellora", "Ajanta & Ellora Caves", "place", "UNESCO Rock-Cut", "Maharashtra", "Chhatrapati Sambhajinagar",
            20.0258, 75.1780, "/assets/goa-fort.jpg", "$", 4.9, ("08:00", "17:30"),
            "Ajanta closed Mon · Ellora closed Tue", "8:30 AM – 12:00 PM", [10, 14],
            ["UNESCO", "Ancient Art", "History", "Sculpture"],
            "Monolithic rock-cut temples and painted Buddhist caves carved directly into volcanic basalt cliffs over 1,500 years ago.",
            "Do not miss Ellora's Kailasa Temple (Cave 16)—carved top-down from a single colossal mountain rock.",
            "ElloraCaves", baseline_crowd=54, wait_mins_base=8,
        ),
        make_place(
            "rann-of-kutch", "Great Rann of Kutch", "place", "White Salt Desert", "Gujarat", "Bhuj / Dhordo",
            23.7337, 69.8597, "/assets/hero-goa-sunset.jpg", "$$", 4.8, ("06:00", "22:00"),
            "Permit required · Peak Rann Utsav season Nov–Feb", "5:00 PM – 8:30 PM", [17, 20],
            ["Salt Desert", "Full Moon", "Culture", "Winter Peak"],
            "Infinite blinding-white salt flat shimmering silver under winter full moons and blazing pink sunsets.",
            "Obtain your online permit before Dhordo checkpoint; evenings are crisp and windy—pack warm shawls.",
            "RannOfKutch", baseline_crowd=66, wait_mins_base=12,
        ),
        make_place(
            "statue-of-unity", "Statue of Unity & Valley of Flowers", "place", "Monument & Hills", "Gujarat", "Kevadia",
            21.8380, 73.7191, "/assets/india-northeast.jpg", "$$", 4.7, ("08:00", "18:00"),
            "Closed Mondays · Evening projection mapping show", "9:00 AM – 11:30 AM", [11, 17],
            ["Monument", "River View", "Family", "Architecture"],
            "World's tallest statue soaring above the Narmada River gorge framed by botanical gardens and Satpura hills.",
            "Pre-book Viewing Gallery tickets online, especially during late-December holiday rush.",
            "StatueOfUnity", baseline_crowd=70, wait_mins_base=20,
        ),
        make_place(
            "diu-nagoa", "Diu Fort & Nagoa Beach", "place", "Coastal Island UT", "Dadra & Nagar Haveli and Daman & Diu", "Diu",
            20.7144, 70.9874, "/assets/goa-palolem.jpg", "Free", 4.6, ("06:00", "20:00"),
            "Open daily · Peaceful coastal fort & palm crescent beach", "4:30 PM – 6:30 PM", [16, 18],
            ["Beach", "Portuguese Fort", "Quiet", "Sunset"],
            "Laid-back Portuguese-era island blending calm turquoise coves, crumbling sea bastions, and sleepy pastel lanes.",
            "Rent a scooter along the sunset cliff loop near INS Khukri Memorial for empty ocean horizons.",
            "DiuTourism", baseline_crowd=41, wait_mins_base=0,
        ),

        # --- SOUTH INDIA ---
        make_place(
            "alleppey-backwaters", "Alleppey Backwaters & Houseboats", "place", "Tropical Canals", "Kerala", "Alappuzha",
            9.4981, 76.3388, "/assets/india-kerala.jpg", "$$$", 4.9, ("06:30", "18:30"),
            "Shikaras & Kettuvallams active all day · Peak Dec season", "6:30 AM – 10:00 AM", [11, 17],
            ["Houseboat", "Sunrise", "Palm Canals", "Slow Travel"],
            "Emerald lagoons threaded by sleepy villages, coconut groves, and gliding thatched wooden houseboats.",
            "Book a smaller country-canoe sunrise cruise through narrow village canals that big houseboats can't enter.",
            "AlleppeyBackwaters", baseline_crowd=62, wait_mins_base=8,
        ),
        make_place(
            "munnar-tea", "Munnar Tea Estates & Kolukkumalai", "place", "Misty Highlands", "Kerala", "Munnar",
            10.0889, 77.0595, "/assets/india-northeast.jpg", "$$", 4.8, ("05:30", "18:00"),
            "Peak misty winter mornings · Sunrise jeeps start 4:30 AM", "6:00 AM – 10:00 AM", [8, 12],
            ["Tea Hills", "Sunrise", "Clouds", "Cool Weather"],
            "Sculpted velvet-green Western Ghats hills blanketed in swirling morning cloud and aromatic spice trails.",
            "Head up to Kolukkumalai—the world's highest organic tea plantation—for a cinematic cloud-sea sunrise.",
            "Munnar", baseline_crowd=60, wait_mins_base=10,
        ),
        make_place(
            "varkala-cliff", "Varkala Cliff & Black Sand Beach", "place", "Cliffside Beach", "Kerala", "Varkala",
            8.7379, 76.7163, "/assets/hero-goa-sunset.jpg", "$$", 4.8, ("00:00", "23:59"),
            "Cliff cafes & sunset decks open ~7:30 AM–10:30 PM", "4:30 PM – 8:30 PM", [17, 20],
            ["Cliffside", "Surf", "Sunset", "Cafes"],
            "Dramatic red laterite cliffs lined with bohemian yoga cafes towering directly over golden-amber surf breaks.",
            "Walk north past the helipad toward Odayam & Edava beaches for serene untouched coastline.",
            "VarkalaCliff", is_24h=True, baseline_crowd=64, wait_mins_base=5,
        ),
        make_place(
            "kashi-art-kochi", "Kashi Art Café", "cafe", "Courtyard Gallery Cafe", "Kerala", "Fort Kochi",
            9.9660, 76.2425, "/assets/goa-cafe.jpg", "$$", 4.7, ("08:30", "22:00"),
            "Open daily · Contemporary art gallery & sunlit courtyard", "9:00 AM – 12:30 PM", [10, 14],
            ["Art Gallery", "Chocolate Cake", "Fort Kochi", "Brunch"],
            "Fort Kochi's iconic whitewashed gallery-cafe serving famed chocolate cake, spiced coffee, and rotating local art.",
            "Pair with a morning stroll past Chinese Fishing Nets and Jew Town antique lanes.",
            "KashiArtCafe", venue_handle="kashiartcafe", baseline_crowd=61, wait_mins_base=10, wifi="Good",
        ),
        make_place(
            "hampi-ruins", "Hampi Temple Ruins & Matanga Hill", "place", "UNESCO Boulder Kingdom", "Karnataka", "Hampi",
            15.3350, 76.4600, "/assets/goa-fort.jpg", "$", 4.9, ("06:00", "18:00"),
            "Temples dawn–dusk · Matanga sunrise/sunset iconic", "5:45 AM – 9:00 AM", [16, 18],
            ["UNESCO", "Sunrise", "Boulders", "Cycling"],
            "Surreal Martian boulder-strewn river valley holding the breathtaking Vijayanagara stone chariot and carved ruins.",
            "Rent a bicycle for the Royal Enclosure loop, then cross the Tungabhadra by coracle boat to Sanapur Lake.",
            "Hampi", baseline_crowd=58, wait_mins_base=5,
        ),
        make_place(
            "coorg-gokarna", "Gokarna Om Beach & Kudle Cliff", "place", "Laid-Back Coast", "Karnataka", "Gokarna",
            14.5194, 74.3186, "/assets/goa-palolem.jpg", "Free", 4.7, ("00:00", "23:59"),
            "Beach trail open all day · Shacks active ~7:30 AM–10 PM", "4:00 PM – 6:30 PM", [16, 18],
            ["Beach Trek", "Sunset", "Chill", "South Coast"],
            "Raw palm-framed coves connected by a scenic coastal cliff hike—India's calmer spiritual cousin to Goa.",
            "Hike from Kudle to Om, Half Moon, and Paradise Beach in late afternoon with plenty of water.",
            "Gokarna", is_24h=True, baseline_crowd=53, wait_mins_base=0,
        ),
        make_place(
            "toit-bengaluru", "Toit Brewpub Indiranagar", "party", "Craft Brewery & Nightlife", "Karnataka", "Bengaluru",
            12.9788, 77.6407, "/assets/goa-party.jpg", "$$$", 4.7, ("12:00", "01:00"),
            "Open daily · Buzzing Indiranagar craft-beer institution", "7:30 PM – 11:30 PM", [20, 23],
            ["Craft Beer", "Indiranagar", "High Energy", "Food"],
            "Bengaluru's quintessential brick-walled microbrewery pouring Tintin Wit and Basmati Blonde to packed joyful rooms.",
            "Arrive before 7 PM on Fridays and Saturdays to beat the 45-minute Indiranagar waitlist.",
            "ToitBeerCo", venue_handle="toitbeerco", baseline_crowd=84, wait_mins_base=25, dress_code="Casual chic",
        ),
        make_place(
            "araku-bengaluru", "Araku Coffee Indiranagar", "cafe", "Flagship Coffee Lab", "Karnataka", "Bengaluru",
            12.9708, 77.6401, "/assets/goa-cafe.jpg", "$$$", 4.8, ("08:00", "23:00"),
            "Open daily · Multi-level architectural specialty roastery", "9:00 AM – 1:00 PM", [10, 17],
            ["Single Origin", "Fast Wi-Fi", "Design", "Pour-Over"],
            "Award-winning biodynamic Eastern Ghats coffee served inside a sunlit sculptural Indiranagar coffee flagship.",
            "Head to the mezzanine pour-over bar and sample their seasonal fermented experimental lots.",
            "ArakuCoffee", venue_handle="arakucoffeein", baseline_crowd=64, wait_mins_base=8, wifi="Very fast",
        ),
        make_place(
            "ooty-mahabalipuram", "Mahabalipuram Shore Temple & Ooty", "place", "Coastal & Hill Heritage", "Tamil Nadu", "Mahabalipuram",
            12.6162, 80.1993, "/assets/goa-fort.jpg", "$", 4.8, ("06:00", "18:00"),
            "Shore Temple 6 AM–6 PM · Crisp Bay of Bengal sunrise", "6:00 AM – 8:30 AM", [10, 17],
            ["UNESCO", "Sunrise", "Stone Carving", "Sea Breeze"],
            "8th-century Pallava granite shrines standing right against rolling surf along the Coromandel coast.",
            "Come right at sunrise for golden light off the waves before day-tripper buses roll down from Chennai.",
            "Mahabalipuram", baseline_crowd=55, wait_mins_base=8,
        ),
        make_place(
            "amethyst-chennai", "Amethyst Café", "cafe", "Heritage Mansion Cafe", "Tamil Nadu", "Royapettah, Chennai",
            13.0588, 80.2602, "/assets/goa-cafe.jpg", "$$$", 4.6, ("10:00", "22:30"),
            "Open daily · Restored colonial bungalow amidst wild gardens", "4:00 PM – 7:00 PM", [17, 20],
            ["Garden", "Heritage", "Boutique", "Quiet"],
            "An oasis of calm inside a sprawling restored Chennai bungalow—frangipani canopies, boutique design, and crisp iced teas.",
            "Grab the shaded veranda table overlooking the courtyard pond during late-afternoon breeze.",
            "AmethystChennai", venue_handle="theamethyststore", baseline_crowd=49, wait_mins_base=5, wifi="Good",
        ),
        make_place(
            "charminar-hyderabad", "Charminar & Golconda Fort", "place", "Deccan Heritage", "Telangana", "Hyderabad",
            17.3616, 78.4747, "/assets/india-varanasi.jpg", "$", 4.8, ("09:00", "17:30"),
            "Charminar till 5:30 PM · Laad Bazaar glowing till midnight", "5:30 PM – 9:30 PM", [18, 22],
            ["Iconic", "Street Food", "Bazaar", "Night Glow"],
            "Iconic 1591 four-minaret granite arch crowned by bustling bangle bazaars, Irani chai, and legendary midnight biryani.",
            "Stop by Nimrah Cafe for warm Osmania biscuits & Irani chai facing the illuminated Charminar facade.",
            "CharminarHyderabad", baseline_crowd=82, wait_mins_base=10,
        ),
        make_place(
            "roastery-hyderabad", "Roastery Coffee House", "cafe", "Bungalow Roastery", "Telangana", "Banjara Hills, Hyderabad",
            17.4198, 78.4352, "/assets/goa-cafe.jpg", "$$", 4.7, ("08:00", "23:00"),
            "Open daily · Lush garden courtyard & cranberry coffee", "10:00 AM – 6:00 PM", [17, 20],
            ["Cranberry Coffee", "Garden", "Fast Wi-Fi", "Nomad"],
            "Cult Indian specialty coffee house known for its sparkling cranberry espresso inside a serene Banjara Hills villa.",
            "Best courtyard light hits between 4 PM and 6 PM; outdoor seating fills swiftly on weekends.",
            "RoasteryCoffeeHouse", venue_handle="roasterycoffeehouseindia", baseline_crowd=66, wait_mins_base=10, wifi="Very fast",
        ),
        make_place(
            "araku-vizag", "Araku Valley & RK Beach", "place", "Coffee Valley & Coast", "Andhra Pradesh", "Visakhapatnam",
            18.3273, 82.8775, "/assets/india-northeast.jpg", "$", 4.7, ("06:00", "18:00"),
            "Scenic Vistadome rail morning ride · Borra Caves 10 AM–5 PM", "7:00 AM – 11:30 AM", [10, 14],
            ["Coffee Hills", "Train Ride", "Waterfalls", "Nature"],
            "Mist-wrapped Eastern Ghats tribal valley famed for organic Arabica plantations, dramatic limestone caves, and train vistas.",
            "Book the glass-roofed Vistadome train from Visakhapatnam for 58 tunnels across mountain bridges.",
            "ArakuValley", baseline_crowd=48, wait_mins_base=5,
        ),
        make_place(
            "puducherry-whitetown", "White Town & Promenade Beach", "place", "French Quarter", "Puducherry", "Puducherry",
            11.9338, 79.8342, "/assets/goa-fontainhas.jpg", "Free", 4.7, ("00:00", "23:59"),
            "Car-free evening Promenade · Cafes open ~8 AM–10:30 PM", "6:30 AM – 9:30 AM or 5 PM", [17, 20],
            ["French Quarter", "Cafes", "Cycling", "Bougainvillea"],
            "Mustard-yellow colonial mansions dripping with magenta bougainvillea beside breezy Bay of Bengal sunrise waves.",
            "Rent a bicycle at 6:30 AM for golden light across Rue Romain Rolland and fresh croissants.",
            "PondicherryWhiteTown", is_24h=True, baseline_crowd=57, wait_mins_base=0,
        ),

        # --- EAST & CENTRAL INDIA ---
        make_place(
            "darjeeling-tiger-hill", "Darjeeling Tiger Hill & Tea Gardens", "place", "Himalayan Tea Town", "West Bengal", "Darjeeling",
            27.0360, 88.2627, "/assets/india-himalayas.jpg", "$", 4.8, ("04:00", "18:00"),
            "Tiger Hill sunrise viewing ~5:45 AM IST in winter", "5:00 AM – 9:00 AM", [5, 11],
            ["Kanchenjunga", "Sunrise", "Toy Train", "Tea"],
            "Crisp mountain mornings watching first golden sun ignite Kanchenjunga above terraced Darjeeling first-flush estates.",
            "Winter skies are the clearest of the year for Kanchenjunga views—leave town by 4:15 AM.",
            "Darjeeling", baseline_crowd=62, wait_mins_base=10,
        ),
        make_place(
            "glenarys-darjeeling", "Glenary’s Bakery & Cafe", "cafe", "Colonial Heritage Bakery", "West Bengal", "Darjeeling",
            27.0434, 88.2654, "/assets/goa-cafe.jpg", "$$", 4.6, ("07:30", "21:30"),
            "Open daily · Rooftop tea deck & classic bakery", "8:30 AM – 11:30 AM", [10, 17],
            ["Heritage", "Bakery", "Mountain View", "Tea"],
            "Century-old whitewashed mountain bakery serving warm mince pies, hot chocolate, and sweeping valley views.",
            "Grab the glassed upper terrace tables in the morning for clear sunlit views of the peaks.",
            "Glenarys", venue_handle="glenarys", baseline_crowd=65, wait_mins_base=12, wifi="Moderate",
        ),
        make_place(
            "flurys-kolkata", "Flurys Park Street", "cafe", "Iconic Tea Room", "West Bengal", "Park Street, Kolkata",
            22.5535, 88.3526, "/assets/goa-cafe.jpg", "$$", 4.6, ("07:30", "23:00"),
            "Open daily · Magical lights along Park Street in late Dec", "8:30 AM – 11:00 AM or 5 PM", [17, 21],
            ["Christmas Lights", "Heritage", "Bakery", "Kolkata"],
            "Kolkata's 1927 Swiss-style tea room roaring with nostalgic charm, rum balls, and festive December Park Street glow.",
            "Late December Christmas–NYE week sees Park Street lit like a festival—expect cheerful queues.",
            "FlurysKolkata", venue_handle="flurysindia", baseline_crowd=79, wait_mins_base=20, wifi="Good",
        ),
        make_place(
            "konark-odisha", "Konark Sun Temple & Puri Beach", "place", "UNESCO Marvel", "Odisha", "Konark / Puri",
            19.8876, 86.0945, "/assets/goa-fort.jpg", "$", 4.9, ("06:00", "20:00"),
            "Open sunrise–sunset · Evening light show", "6:30 AM – 9:30 AM", [10, 16],
            ["UNESCO", "Sculpture", "Coast", "Sunrise"],
            "13th-century stone chariot pulled by seven carved horses aligned to catch the very first rays off the Bay of Bengal.",
            "Drive the scenic Marine Drive straight between Konark and Puri's Golden Beach.",
            "KonarkSunTemple", baseline_crowd=58, wait_mins_base=8,
        ),
        make_place(
            "bodh-gaya-bihar", "Mahabodhi Temple & Nalanda", "place", "UNESCO Spiritual", "Bihar", "Bodh Gaya",
            24.6961, 84.9914, "/assets/india-varanasi.jpg", "Free", 4.9, ("05:00", "21:00"),
            "Open daily · Phone-free inner sanctum serenity", "5:30 AM – 8:30 AM", [7, 17],
            ["UNESCO", "Meditation", "History", "Peaceful"],
            "Sacred Bodhi Tree sanctuary where the Buddha attained enlightenment, ringed by monasteries from across Asia.",
            "Phones stay at the entrance locker; enjoy unhurried morning chanting beneath the lanterns.",
            "BodhGaya", baseline_crowd=49, wait_mins_base=5,
        ),
        make_place(
            "hundru-jharkhand", "Hundru Falls & Netarhat", "place", "Plateau Waterfall", "Jharkhand", "Ranchi",
            23.4508, 85.6679, "/assets/india-northeast.jpg", "$", 4.6, ("07:00", "17:00"),
            "Best viewed in bright daylight · Clear winter water flow", "9:00 AM – 1:00 PM", [11, 14],
            ["Waterfall", "Nature", "Day Trip", "Quiet"],
            "Dramatic 98m Subarnarekha River cascade plunging through wooded Chota Nagpur granite cliffs.",
            "Bring good grip shoes for the stone steps down to the misty base pool.",
            "HundruFalls", baseline_crowd=39, wait_mins_base=0,
        ),
        make_place(
            "khajuraho-mp", "Khajuraho Temples & Kanha", "place", "UNESCO Architecture", "Madhya Pradesh", "Khajuraho",
            24.8318, 79.9199, "/assets/goa-fort.jpg", "$", 4.9, ("06:00", "18:00"),
            "Open sunrise–sunset · Evening heritage sound show", "7:00 AM – 10:00 AM", [10, 16],
            ["UNESCO", "Sculpture", "Wildlife Nearby", "History"],
            "Lacy sandstone Chandela shrines celebrated worldwide for astonishing medieval sculptural mastery.",
            "Pair Western Group temples with a dawn safari south at Panna or Kanha Tiger Reserve.",
            "Khajuraho", baseline_crowd=44, wait_mins_base=5,
        ),
        make_place(
            "chitrakote-cg", "Chitrakote Waterfalls", "place", "Horseshoe Falls", "Chhattisgarh", "Bastar / Jagdalpur",
            19.2072, 81.7001, "/assets/india-northeast.jpg", "$", 4.7, ("06:30", "18:30"),
            "Open daily · Boat rides below the spray in winter", "7:30 AM – 10:30 AM or 4 PM", [11, 16],
            ["Waterfall", "Offbeat", "Sunset", "Nature"],
            "India's widest horseshoe waterfall roaring across the Indravati River—often called the 'Niagara of India'.",
            "Winter flow is crystal clear and calm enough for boats right beneath the shimmering mist.",
            "ChitrakoteFalls", baseline_crowd=33, wait_mins_base=0,
        ),

        # --- NORTHEAST INDIA (ALL 7 SISTERS + SIKKIM) ---
        make_place(
            "cherrapunji-meghalaya", "Cherrapunji & Double Decker Root Bridge", "place", "Living Wonder", "Meghalaya", "Sohra / Dawki",
            25.2512, 91.6716, "/assets/india-northeast.jpg", "$", 4.9, ("06:00", "17:00"),
            "Dry winter gives glassy Dawki river & sunny hikes", "7:00 AM – 1:00 PM", [9, 13],
            ["Waterfalls", "Trekking", "Offbeat", "Emerald"],
            "Misty canyons, cascading turquoise falls, and centuries-old living rubber-tree bridges woven over jungle streams.",
            "3,500 stone steps down to Nongriat—start by 7 AM and pair with crystal-clear Dawki boating the next day.",
            "Meghalaya", baseline_crowd=46, wait_mins_base=5,
        ),
        make_place(
            "dylans-shillong", "Dylan’s Café", "cafe", "Indie Music Cafe", "Meghalaya", "Shillong",
            25.5688, 91.8942, "/assets/goa-cafe.jpg", "$$", 4.7, ("10:30", "21:30"),
            "Open daily (check Tue) · Cozy acoustic & Bob Dylan vibe", "4:00 PM – 8:00 PM", [17, 20],
            ["Live Music", "Indie", "Hot Chocolate", "Cozy"],
            "Shillong's soulful tribute to rock-and-roll culture with wooden interiors, hearty waffles, and rich winter cocoa.",
            "Try the slow-melted hot chocolate on chilly December evenings in Scotland of the East.",
            "DylansCafeShillong", venue_handle="dylans_cafe", baseline_crowd=58, wait_mins_base=8, wifi="Good",
        ),
        make_place(
            "kaziranga-assam", "Kaziranga & Majuli Island", "place", "Wildlife & River Island", "Assam", "Kaziranga / Jorhat",
            26.5775, 93.1711, "/assets/india-northeast.jpg", "$$", 4.8, ("05:30", "16:30"),
            "Safaris open Nov–Apr · Crisp winter dawn mist", "5:30 AM – 9:30 AM", [6, 15],
            ["UNESCO", "Safari", "Rhinos", "Slow Travel"],
            "UNESCO tall-grass floodplains sheltering two-thirds of the world's one-horned rhinos alongside serene Majuli Island.",
            "Book Central (Kohora) & Western (Bagori) jeep ranges separately for maximum wildlife sightings.",
            "Kaziranga", baseline_crowd=47, wait_mins_base=10,
        ),
        make_place(
            "gangtok-sikkim", "Tsomgo Lake & Gangtok", "place", "Alpine Sikkim", "Sikkim", "East Sikkim",
            27.3742, 88.7619, "/assets/india-himalayas.jpg", "$$", 4.8, ("07:00", "16:00"),
            "Protected Area Permit needed · Snow blankets winter shores", "8:30 AM – 12:30 PM", [10, 13],
            ["Glacial Lake", "Himalayas", "Monasteries", "Snow"],
            "Sacred emerald glacial lake perched at 3,753m, ringed by snowy ridges, yak trails, and buzzing prayer wheels.",
            "Carry passport-size photos and valid ID to arrange permits easily via registered Gangtok operators.",
            "Sikkim", baseline_crowd=52, wait_mins_base=10,
        ),
        make_place(
            "tawang-arunachal", "Tawang Monastery & Sela Pass", "place", "Eastern Himalayas", "Arunachal Pradesh", "Tawang",
            27.5861, 91.8576, "/assets/india-himalayas.jpg", "$$", 4.9, ("06:00", "17:00"),
            "Inner Line Permit (ILP) required · Sela Pass snowy in Dec", "8:00 AM – 12:00 PM", [9, 13],
            ["Monastery", "Snow Pass", "Offbeat", "Himalayas"],
            "India's largest monastery perched dramatically over glacial valleys, reached via high-altitude frozen Sela Pass.",
            "Apply for e-ILP online ahead of time; check winter road snow conditions before crossing Sela.",
            "Tawang", baseline_crowd=29, wait_mins_base=0,
        ),
        make_place(
            "dzukou-nagaland", "Dzükou Valley & Kisama Heritage", "place", "Emerald Valley Trek", "Nagaland", "Kohima",
            25.5579, 94.0793, "/assets/india-northeast.jpg", "$", 4.9, ("06:00", "17:00"),
            "ILP required · Clear golden-frost views in winter", "7:00 AM – 11:00 AM", [9, 13],
            ["Trekking", "Offbeat", "Valley", "Culture"],
            "Dramatic rolling amphitheater of wild bamboo hills and winding turquoise streams bordering Nagaland and Manipur.",
            "Start the Viswema trail before 7 AM with thermal layers for crisp sub-5°C highland winds.",
            "DzukouValley", baseline_crowd=26, wait_mins_base=0,
        ),
        make_place(
            "loktak-manipur", "Loktak Lake & Phumdis", "place", "Floating Lake", "Manipur", "Moirang / Imphal",
            24.5528, 93.8147, "/assets/india-kerala.jpg", "$", 4.7, ("06:00", "17:30"),
            "Sunrise view from Sendra Hill · Clear winter skies", "6:30 AM – 9:30 AM", [8, 16],
            ["Floating Islands", "Offbeat", "Sunrise", "Nature"],
            "Northeast India's largest freshwater lake dotted with floating circular moss islands and the world's only floating park.",
            "Climb Sendra Hill viewpoint right at dawn when fishermen paddle across mirror-flat mist.",
            "LoktakLake", baseline_crowd=25, wait_mins_base=0,
        ),
        make_place(
            "reiek-mizoram", "Reiek Peak & Vantawng Falls", "place", "Cloud Ridge", "Mizoram", "Aizawl",
            23.6947, 92.6054, "/assets/india-northeast.jpg", "$", 4.7, ("06:30", "17:00"),
            "ILP required · Crisp panoramic hill ridges", "8:00 AM – 12:00 PM", [10, 14],
            ["Offbeat", "Views", "Village", "Quiet"],
            "Sweeping mist-rimmed ridge soaring above Mizo valleys with tranquil bamboo trails and towering two-tier waterfalls.",
            "Combine with an evening stroll across quiet, spotless hillside lanes of Aizawl.",
            "Mizoram", baseline_crowd=22, wait_mins_base=0,
        ),
        make_place(
            "neermahal-tripura", "Neermahal & Ujjayanta Palace", "place", "Water Palace", "Tripura", "Agartala / Melaghar",
            23.4956, 91.3208, "/assets/india-kerala.jpg", "$", 4.7, ("08:00", "17:30"),
            "Boat ferry across Rudrasagar Lake active till dusk", "3:30 PM – 5:30 PM", [15, 17],
            ["Water Palace", "Offbeat", "Sunset", "History"],
            "Fairy-tale red-and-white royal water palace floating in the center of glassy Rudrasagar Lake.",
            "Catch the final boat ride around 4 PM for soft crimson reflections on the palace domes.",
            "Neermahal", baseline_crowd=28, wait_mins_base=5,
        ),

        # --- ISLANDS ---
        make_place(
            "radhanagar-andaman", "Radhanagar Beach (Swaraj Dweep)", "place", "Coral Island Beach", "Andaman & Nicobar", "Havelock Island",
            11.9845, 92.9508, "/assets/india-andaman.jpg", "Free", 4.9, ("06:00", "18:00"),
            "Crystal calm December dive & swim visibility", "3:30 PM – 5:45 PM", [16, 18],
            ["Turquoise", "Sunset", "Diving", "Quiet"],
            "Asia's celebrated ivory-sand crescent kissed by neon cyan waters and towering tropical rainforest canopy.",
            "Book Makruzz/Nautika morning ferries from Port Blair early during Christmas–NYE peak week.",
            "RadhanagarBeach", baseline_crowd=45, wait_mins_base=0,
        ),
        make_place(
            "agatti-lakshadweep", "Agatti & Bangaram Coral Atolls", "place", "Turquoise Atoll", "Lakshadweep", "Lakshadweep Islands",
            10.8588, 72.1941, "/assets/india-andaman.jpg", "$$$", 4.9, ("06:00", "18:30"),
            "Entry permit required · Glassy calm lagoon Dec–Apr", "7:00 AM – 4:30 PM", [10, 15],
            ["Lagoon", "Snorkeling", "Island", "Ultra Quiet"],
            "Untouched coral ring islands floating inside electric aquamarine lagoons—India's closest answer to the Maldives.",
            "Apply for ePermit via Lakshadweep portal weeks ahead; December offers peak water clarity for reefs.",
            "Lakshadweep", baseline_crowd=18, wait_mins_base=0,
        ),
    ]


def main() -> None:
    existing = json.loads(SEED_PATH.read_text(encoding="utf-8"))

    # Upgrade existing 34 Goa places with state, zone='goa', goa_subregion & verified Instagram metadata
    goa_places = []
    for p in existing["places"]:
        # Only re-process if original Goa place
        if p.get("state") and p["state"] != "Goa":
            continue
        pid = p["id"]
        sub = p.get("goa_subregion") or p.get("region", "north")
        p["state"] = "Goa"
        p["region"] = "goa"
        p["goa_subregion"] = sub
        if pid in GOA_VENUE_IG:
            handle, kind, tag = GOA_VENUE_IG[pid]
            p["instagram"] = make_ig(handle, kind, tag, "Goa")
        else:
            p["instagram"] = make_ig("goatourism", "official_board", "GoaTourism", "Goa")
        if pid == "club-cubana-arpora":
            p["insider_tip"] = "Note: Venue operations have faced intermittent closures—always verify live status on Instagram or local party listings before heading up Arpora Hill."
        goa_places.append(p)

    india_places = build_india_places()
    all_places = goa_places + india_places

    # Extra pan-India peak-season events
    existing_evt_ids = {e["id"] for e in existing["events"]}
    extra_events = [
        {
            "id": "evt-rann-utsav",
            "place_id": "rann-of-kutch",
            "title": "Rann Utsav — White Desert Full Moon Nights",
            "venue_name": "Dhordo Tent City",
            "area": "Kutch",
            "region": "west",
            "genre": "Folk / Cultural / Stargazing",
            "start_iso": "2026-12-27T17:00:00+05:30",
            "end_iso": "2026-12-27T22:30:00+05:30",
            "price_label": "Permit / Package",
            "lineup": "Kutchi Folk Ensembles & Desert Crafts Bazaar",
            "status": "tonight",
            "ticket_url": "https://www.instagram.com/gujarattourism/",
            "source_note": "Official Season Calendar",
        },
        {
            "id": "evt-park-street-nye",
            "place_id": "flurys-kolkata",
            "title": "Park Street Christmas & NYE Illumination Walk",
            "venue_name": "Park Street Promenade",
            "area": "Kolkata",
            "region": "east",
            "genre": "Live Brass / Festive Street",
            "start_iso": "2026-12-27T18:00:00+05:30",
            "end_iso": "2026-12-31T23:55:00+05:30",
            "price_label": "Free Street Access",
            "lineup": "Heritage Choirs, Cafes & Carnival Lights",
            "status": "tonight",
            "ticket_url": "https://www.instagram.com/wbtourismofficial/",
            "source_note": "Annual Winter Festival",
        },
        {
            "id": "evt-bastian-nye",
            "place_id": "bastian-mumbai",
            "title": "Skyline NYE 2027 — 48th Floor Countdown",
            "venue_name": "Bastian – At The Top",
            "area": "Dadar West, Mumbai",
            "region": "west",
            "genre": "House / Luxury Club",
            "start_iso": "2026-12-31T21:00:00+05:30",
            "end_iso": "2027-01-01T02:30:00+05:30",
            "price_label": "Table Min Spend",
            "lineup": "Resident DJs & Mumbai Skyline Fireworks",
            "status": "upcoming",
            "ticket_url": "https://www.instagram.com/bastianmumbai/",
            "source_note": "Check @bastianmumbai",
        },
    ]
    events = existing["events"] + [e for e in extra_events if e["id"] not in existing_evt_ids]

    # Extra nationwide starter check-ins
    existing_ci_places = {c["place_id"] for c in existing["seed_checkins"]}
    extra_checkins = [
        ("taj-mahal-agra", "Riya S.", "chill", 15, "Fog clears fast past 8 AM—golden pink marble light right at dawn.", "View", 48),
        ("toit-bengaluru", "Siddharth R.", "packed", 25, "Tintin Wit fresh on tap, lively Saturday-night buzz across all floors.", "Crowd", 31),
        ("bastian-mumbai", "Ananya M.", "packed", 20, "48th-floor skyline glowing—reservations strongly checked at the lobby.", "Vibe", 22),
        ("cherrapunji-meghalaya", "Kabir N.", "quiet", 0, "Dry crisp winter air, Dawki river water clarity looks surreal right now.", "Tip", 95),
        ("pangong-ladakh", "Tenzin L.", "quiet", 0, "Sub-zero wind but blinding crystal skies—edges of lake starting to freeze!", "Weather", 110),
    ]
    checkins = list(existing["seed_checkins"])
    for pid, author, level, wait, note, tag, mins in extra_checkins:
        if pid not in existing_ci_places:
            checkins.append({
                "place_id": pid,
                "author": author,
                "crowd_level": level,
                "wait_mins": wait,
                "vibe_note": note,
                "tag": tag,
                "minutes_ago": mins,
            })

    # Attach counts to state tourism directory
    counts: dict[str, int] = {}
    for p in all_places:
        counts[p["state"]] = counts.get(p["state"], 0) + 1
    tourism_dir = []
    for s in STATE_TOURISM:
        tourism_dir.append({
            **s,
            "handle_url": f"https://www.instagram.com/{s['handle']}/",
            "hashtag_url": f"https://www.instagram.com/explore/tags/{s['tag'].lower()}/",
            "destination_count": counts.get(s["name"], 0),
        })

    out = {
        "meta": {
            "season": "Peak Winter · Dec 2026 – Jan 2027",
            "states_covered": len([s for s in STATE_TOURISM if s["kind"] == "State"]),
            "uts_covered": len([s for s in STATE_TOURISM if s["kind"] == "UT"]),
            "total_destinations": len(all_places),
            "region_bounds": {
                "all": {"label": "All India", "center": [22.4, 79.4], "zoom": 5},
                "goa": {"label": "Goa Live", "center": [15.37, 73.91], "zoom": 10},
                "north": {"label": "North & Himalayas", "center": [29.4, 76.8], "zoom": 6},
                "west": {"label": "West India", "center": [20.8, 72.5], "zoom": 6},
                "south": {"label": "South India", "center": [13.0, 77.5], "zoom": 6},
                "east": {"label": "East India", "center": [22.8, 86.2], "zoom": 6},
                "northeast": {"label": "Northeast", "center": [25.6, 92.2], "zoom": 7},
                "central": {"label": "Central India", "center": [22.0, 80.5], "zoom": 6},
                "islands": {"label": "Islands", "center": [11.6, 82.8], "zoom": 5},
            },
        },
        "advisories": [
            {
                "id": "adv-curfew",
                "severity": "important",
                "tag": "Goa Nightlife Rule",
                "title": "Midnight outdoor sound curfew applies across coastal Goa",
                "body": "Open-air speakers typically wind down by 12:00 AM unless moved into sound-proofed indoor rooms. Plan NYE jumps accordingly.",
            },
            {
                "id": "adv-winter",
                "severity": "info",
                "tag": "Pan-India Peak Season",
                "title": "Dec 2026: Snow peaks, desert Utsav & Sunburn in Mumbai",
                "body": "Gulmarg/Manali/Sela see snow advisories; Rann Utsav & Goa NYE (HillTop, Thalassa, Raeeth) peak now; Sunburn flagship moved to Mumbai.",
            },
            {
                "id": "adv-permits",
                "severity": "warn",
                "tag": "Permits & Traffic",
                "title": "ILP / ePermits for Northeast, Ladakh, Andamans & Lakshadweep",
                "body": "Arrange Inner Line & ferry permits early in December. Expect heavy evening traffic in Vagator–Anjuna, Indiranagar, and Park Street.",
            },
        ],
        "state_tourism": tourism_dir,
        "places": all_places,
        "events": events,
        "seed_checkins": checkins,
    }

    SEED_PATH.write_text(json.dumps(out, indent=2, ensure_ascii=False), encoding="utf-8")
    states_present = {p["state"] for p in all_places}
    missing = {s["name"] for s in STATE_TOURISM} - states_present
    print(f"Wrote {len(all_places)} destinations ({len(goa_places)} Goa + {len(india_places)} Pan-India)")
    print(f"States & UTs covered: {len(states_present)}/36 | Missing: {sorted(missing)}")
    print(f"Official tourism directory entries: {len(tourism_dir)}")


if __name__ == "__main__":
    main()
