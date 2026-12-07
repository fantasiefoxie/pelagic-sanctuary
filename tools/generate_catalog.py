import json
import math
import hashlib
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "src" / "data"
OUT.mkdir(parents=True, exist_ok=True)

KINDS = {
    "shark": dict(group="Shark", body="shark", movement="thunniform", diet="carnivore", zone="open", depth=[0, 400], traits="solitary,ambush", rarity="uncommon"),
    "ray": dict(group="Ray", body="ray", movement="gliding", diet="carnivore", zone="reef", depth=[0, 120], traits="benthic,graceful", rarity="common"),
    "reeffish": dict(group="Reef fish", body="fish", movement="undulate", diet="omnivore", zone="reef", depth=[0, 35], traits="territorial", rarity="common"),
    "fish": dict(group="Fish", body="fish", movement="undulate", diet="carnivore", zone="open", depth=[0, 120], traits="school", rarity="common"),
    "eel": dict(group="Eel", body="eel", movement="anguilliform", diet="carnivore", zone="reef", depth=[0, 200], traits="ambush", rarity="uncommon"),
    "jelly": dict(group="Jellyfish", body="jelly", movement="pulsing", diet="plankton", zone="open", depth=[0, 250], traits="drifting,translucent", rarity="common"),
    "octopus": dict(group="Cephalopod", body="octopus", movement="jet", diet="carnivore", zone="reef", depth=[0, 250], traits="camouflage,solitary,curious", rarity="uncommon", ability="ink"),
    "squid": dict(group="Cephalopod", body="squid", movement="jet", diet="carnivore", zone="open", depth=[0, 500], traits="school", rarity="common", ability="ink"),
    "crab": dict(group="Crustacean", body="crab", movement="walking", diet="omnivore", zone="reef", depth=[0, 80], traits="benthic,armored", rarity="common"),
    "shrimp": dict(group="Crustacean", body="shrimp", movement="walking", diet="detritivore", zone="reef", depth=[0, 120], traits="benthic", rarity="common"),
    "whale": dict(group="Marine mammal", body="whale", movement="paddling", diet="filter", zone="open", depth=[0, 1000], traits="air-breather,migratory,playful", rarity="rare", ability="sonar"),
    "dolphin": dict(group="Marine mammal", body="dolphin", movement="paddling", diet="carnivore", zone="open", depth=[0, 300], traits="air-breather,playful,school", rarity="uncommon", ability="sonar"),
    "seal": dict(group="Marine mammal", body="seal", movement="paddling", diet="carnivore", zone="polar", depth=[0, 150], traits="air-breather,curious", rarity="uncommon"),
    "turtle": dict(group="Sea turtle", body="turtle", movement="paddling", diet="herbivore", zone="reef", depth=[0, 90], traits="air-breather,migratory", rarity="uncommon"),
    "seahorse": dict(group="Fish", body="seahorse", movement="undulate", diet="plankton", zone="reef", depth=[0, 30], traits="camouflage,territorial", rarity="uncommon"),
    "deep": dict(group="Deep-sea fish", body="fish", movement="undulate", diet="carnivore", zone="deep", depth=[400, 3000], traits="bioluminescent,solitary", rarity="rare", ability="glow"),
    "deepjelly": dict(group="Jellyfish", body="jelly", movement="pulsing", diet="plankton", zone="deep", depth=[300, 2500], traits="bioluminescent,drifting", rarity="rare", ability="glow"),
    "polar": dict(group="Polar fish", body="fish", movement="undulate", diet="carnivore", zone="polar", depth=[0, 300], traits="cold-adapted,school", rarity="uncommon"),
    "echinoderm": dict(group="Echinoderm", body="starfish", movement="crawling", diet="detritivore", zone="reef", depth=[0, 120], traits="benthic,regenerates", rarity="common"),
    "urchin": dict(group="Echinoderm", body="urchin", movement="crawling", diet="herbivore", zone="reef", depth=[0, 80], traits="benthic,armored", rarity="common"),
    "mollusc": dict(group="Mollusc", body="clam", movement="drifting", diet="filter", zone="reef", depth=[0, 100], traits="benthic,armored", rarity="common"),
    "anemone": dict(group="Cnidarian", body="anemone", movement="drifting", diet="plankton", zone="reef", depth=[0, 60], traits="benthic,symbiotic", rarity="common"),
    "worm": dict(group="Worm", body="worm", movement="crawling", diet="detritivore", zone="reef", depth=[0, 120], traits="benthic", rarity="common"),
    "isopod": dict(group="Crustacean", body="isopod", movement="walking", diet="detritivore", zone="deep", depth=[150, 2500], traits="benthic,armored,scavenger", rarity="rare"),
    "bird": dict(group="Seabird", body="penguin", movement="paddling", diet="carnivore", zone="polar", depth=[0, 60], traits="air-breather,school", rarity="uncommon"),
}

SPECIES = []


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def add(name, sci, kind, size, speed, traits, colors, blurb, ability=None, pop=50, **over):
    row = dict(KINDS[kind])
    for key, value in over.items():
        if key in row:
            row[key] = value
    row.update(name=name, scientific=sci, id=slug(name), size=float(size), speed=float(speed),
               traits=[t for t in traits.split(",") if t], colors=colors.split(","), blurb=blurb,
               ability=ability or row.get("ability", "none"), popularity=int(pop))
    SPECIES.append(row)


add("Clownfish", "Amphiprion ocellaris", "reeffish", 0.11, 0.34, "school,symbiotic,territorial", "#ff8c42,#fff3dd,#2b5b6b", "Never leaves its anemone: a tiny, bold guardian of a living home.", pop=97)
add("Blue Tang", "Paracanthurus hepatus", "reeffish", 0.31, 0.55, "school,herbivore", "#2f7fd1,#1b3f7a,#ffd94a", "A fleet royal-blue drifter that grazes the reef all day.", pop=94)
add("Yellow Tang", "Zebrasoma flavescens", "reeffish", 0.2, 0.48, "territorial,herbivore", "#f7d138,#ffe987,#26695c", "A sunny little surgeonfish with a scalpel at its tail.", pop=86)
add("Parrotfish", "Scarus ghoban", "reeffish", 0.9, 0.42, "herbivore,symbiotic", "#54c7a3,#f28bb0,#2b6c78", "Crunches coral into the sand that makes tropical beaches.", pop=84)
add("Butterflyfish", "Chaetodon lunula", "reeffish", 0.18, 0.46, "school,symbiotic", "#f7e26b,#2a4d5c,#ef8b58", "A delicate masked visitor that pairs for life.", pop=79)
add("Angelfish", "Pomacanthus imperator", "reeffish", 0.4, 0.44, "territorial,curious", "#f5d94c,#2f6bb0,#1c3040", "Striped like stained glass, gliding through reef shadows.", pop=82)
add("Lionfish", "Pterois volitans", "reeffish", 0.38, 0.35, "ambush,venomous,solitary", "#c65b3f,#f7e7c9,#2a3546", "A slow, magnificent hunter with seventeen venomous spines.", pop=88)
add("Stonefish", "Synanceia verrucosa", "reeffish", 0.35, 0.12, "ambush,venomous,benthic", "#8a6b4f,#b9a078,#34453c", "The best camouflage in the sea, and the most painful mistake.", pop=71)
add("Pufferfish", "Takifugu rubripes", "reeffish", 0.5, 0.32, "armored,venomous,curious", "#e9d67a,#f8f3d8,#3d5a54", "Inflates into a perfect, poisonous little sphere when worried.", pop=90)
add("Boxfish", "Ostracion cubicus", "reeffish", 0.45, 0.3, "armored,curious", "#f3d94f,#4f7f9c,#2b3d4a", "A living golden cube that swims with tiny buzzing fins.", pop=73)
add("Moray Eel", "Gymnothorax javanicus", "eel", 2.2, 0.5, "ambush,solitary", "#8a744c,#c8b17c,#2c3b39", "A patient shadow in the crevice with a second hidden jaw.", pop=85)
add("Wolf Eel", "Anarrhichthys ocellatus", "eel", 2.0, 0.4, "ambush,solitary,cold-adapted", "#7d8b7a,#cfd4b8,#2f4748", "An affectionate giant that crushes sea urchins for breakfast.", pop=68)
add("Giant Clam", "Tridacna gigas", "mollusc", 1.2, 0.02, "symbiotic,filter-feeder,armored", "#6fa6a0,#e7a45f,#3a6f72", "A reef fortress powered by sunlight and tiny algae.", pop=76)
add("Sea Anemone", "Heteractis magnifica", "anemone", 0.8, 0.01, "symbiotic,venomous,benthic", "#c479a8,#f2d2e4,#4f9c98", "A flower that is really a patient, sticky predator.", pop=74)
add("Nudibranch", "Chromodoris annae", "worm", 0.12, 0.08, "benthic,translucent,venomous", "#4f8fd8,#f6a3c4,#f7f0d9", "A riot of colour on the sea floor, stealing stings for defence.", pop=70)
add("Feather Duster Worm", "Sabellastarte spectabilis", "worm", 0.3, 0.01, "filter-feeder,benthic", "#e8a86f,#f7dfb9,#3b6f6e", "Builds a tube and combs plankton from the current.", pop=61)
add("Bobbit Worm", "Eunice aphroditois", "worm", 3.0, 0.35, "ambush,benthic,regenerates", "#a85c4c,#d9a07c,#33454a", "A hidden ambush predator that strikes faster than sight.", pop=64)
add("Hermit Crab", "Pagurus bernhardus", "crab", 0.12, 0.28, "benthic,scavenger,armored", "#d97b4f,#f0c9a0,#4c5d50", "A soft crab with an excellent taste in borrowed shells.", pop=80)
add("Coconut Crab", "Birgus latro", "crab", 0.9, 0.3, "armored,scavenger,territorial", "#7c4a2e,#d19a62,#355044", "The largest land crab, famous for cracking coconuts.", pop=67, zone="reef")
add("Blue Crab", "Callinectes sapidus", "crab", 0.2, 0.42, "armored,scavenger", "#3f8fc4,#e0a860,#28445c", "An ocean sprinter with bright blue swimming paddles.", pop=72)
add("Spiny Lobster", "Panulirus argus", "crab", 0.6, 0.33, "armored,benthic,nocturnal", "#c4643e,#f0b477,#263f4d", "A spiny wanderer that marches in single-file queues.", pop=69)
add("American Lobster", "Homarus americanus", "crab", 0.8, 0.3, "armored,benthic,territorial", "#b34d36,#e8a47b,#2c4b52", "A heavy clawed resident of cold rocky bottoms.", pop=77)
add("Mantis Shrimp", "Odontodactylus scyllarus", "shrimp", 0.3, 0.55, "armored,ambush,curious", "#4fb7b0,#ef9a5a,#2f4a86", "Punches with the speed of a bullet and sees in colour we cannot.", pop=78, ability="shock")
add("Cleaner Shrimp", "Lysmata amboinensis", "shrimp", 0.06, 0.3, "symbiotic,school", "#f2e4d0,#d64545,#4a6670", "A tiny reef doctor that picks parasites from fish.", pop=66)
add("Krill", "Euphausia superba", "shrimp", 0.06, 0.32, "school,filter-feeder,cold-adapted", "#e08a72,#f7d3b8,#2c5c72", "The tiny engine that feeds the entire Southern Ocean.", pop=75, zone="polar")
add("Coral", "Acropora millepora", "anemone", 1.4, 0.005, "symbiotic,filter-feeder,armored", "#f09a8e,#f6d9a8,#3c8a86", "A slow-built city that shelters a quarter of the sea.", pop=88, body="anemone")

add("Great White Shark", "Carcharodon carcharias", "shark", 5.0, 0.92, "apex,migratory,solitary", "#8fa6a8,#f2f2e8,#2c4149", "The ocean's most famous traveller, graceful and misunderstood.", pop=99)
add("Tiger Shark", "Galeocerdo cuvier", "shark", 4.5, 0.82, "apex,nocturnal,curious", "#a7a795,#d7d2b8,#345153", "A striped, endlessly curious shark that eats almost anything.", pop=91)
add("Hammerhead Shark", "Sphyrna mokarran", "shark", 4.0, 0.85, "school,apex,migratory", "#8ca7ae,#d8e4e2,#2c4651", "A wide-headed hunter with eyes at the ends of wings.", pop=88)
add("Whale Shark", "Rhincodon typus", "shark", 11.0, 0.45, "filter-feeder,migratory,gentle", "#3f6a86,#e8f0ea,#c8d9d2", "The largest fish alive: a gentle, star-patterned giant.", pop=96, diet="filter")
add("Basking Shark", "Cetorhinus maximus", "shark", 8.0, 0.4, "filter-feeder,migratory,gentle", "#6f7f85,#dce4dd,#2c4550", "A slow surface cruiser straining plankton through its gills.", pop=78, diet="filter")
add("Bull Shark", "Carcharhinus leucas", "shark", 3.2, 0.8, "apex,territorial,estuary", "#9aa8a8,#e2e7dd,#365159", "The shark that can live in rivers as easily as the sea.", pop=84)
add("Reef Shark", "Carcharhinus perezi", "shark", 2.5, 0.76, "apex,territorial", "#879fa3,#dbe5df,#344e56", "A common, patient guardian of the outer reef.", pop=73, zone="reef")
add("Nurse Shark", "Ginglymostoma cirratum", "shark", 3.0, 0.35, "benthic,nocturnal,gentle", "#9b8f78,#e0d4b8,#3d4f4a", "A docile bottom-dweller that sucks prey like a vacuum.", pop=70)
add("Goblin Shark", "Mitsukurina owstoni", "shark", 3.5, 0.4, "ambush,deep-sea,rare", "#d9a2a0,#f0d9d2,#4a4a5d", "A living fossil with a protruding, trapdoor jaw.", pop=68, zone="deep", depth=[300, 1300], ability="glow")
add("Thresher Shark", "Alopias vulpinus", "shark", 5.0, 0.88, "apex,migratory", "#8ba3a8,#e2e9e2,#334b53", "Herds fish with a tail as long as her whole body.", pop=72)
add("Blue Shark", "Prionace glauca", "shark", 3.5, 0.86, "migratory,school,apex", "#4d82a8,#d9eaf0,#263f57", "The most wide-ranging shark, a blue ghost of the open ocean.", pop=76)
add("Lemon Shark", "Negaprion brevirostris", "shark", 3.0, 0.72, "nocturnal,school,apex", "#d8c887,#f0e6bd,#43584e", "A warm yellow reef regular that hunts by starlight.", pop=67, zone="reef")
add("Leopard Shark", "Triakis semifasciata", "shark", 2.0, 0.62, "school,benthic", "#8e9c9b,#e0e4dc,#364b52", "Speckled like a leopard, common in calm bays.", pop=65)
add("Angel Shark", "Squatina squatina", "shark", 2.4, 0.25, "benthic,ambush,rare", "#9a9a8c,#dcd9c4,#40504f", "A flat, patient shark that buries itself in the sand.", pop=58, body="ray")
add("Greenland Shark", "Somniosus microcephalus", "shark", 6.0, 0.22, "deep-sea,solitary,slow", "#6c7d80,#d3dcd6,#2b3f4a", "The longest-lived vertebrate: centuries in cold dark water.", pop=66, zone="polar", depth=[200, 2200])
add("Spiny Dogfish", "Squalus acanthias", "shark", 1.2, 0.62, "school,migratory", "#8a9a9e,#dfe8e5,#344a55", "A small spined shark that travels in enormous packs.", pop=60)
add("Frilled Shark", "Chlamydoselachus anguineus", "shark", 2.0, 0.45, "deep-sea,ambush,rare", "#7d8b8a,#cfdad2,#2f4350", "An eel-shaped relic with twenty rows of needle teeth.", pop=55, zone="deep", depth=[500, 1600], body="eel")
add("Manta Ray", "Mobula birostris", "ray", 7.0, 0.7, "filter-feeder,migratory,gentle,curious", "#3e586a,#e9f0ec,#a9c4cf", "A winged giant that loops through plankton like a dancer.", pop=95, diet="filter")
add("Devil Ray", "Mobula mobular", "ray", 4.0, 0.75, "filter-feeder,migratory", "#40596b,#e6eee9,#94b6c4", "Smaller cousin of the manta, with a whip-like tail.", pop=65, diet="filter")
add("Southern Stingray", "Hypanus americanus", "ray", 1.6, 0.45, "benthic,ambush,venomous", "#8b8f83,#e3ddc6,#3c4f4d", "A hidden sand-dweller with a barbed tail.", pop=79, ability="shock")
add("Spotted Eagle Ray", "Aetobatus narinari", "ray", 2.5, 0.72, "school,migratory,curious", "#3d5464,#eaf0ea,#c9d9d0", "Flies through shallows in elegant, spotted formations.", pop=74)
add("Torpedo Ray", "Torpedo torpedo", "ray", 0.7, 0.3, "ambush,benthic,electric", "#8b9a94,#dfe5d8,#3c5157", "Stuns prey with a pair of built-in batteries.", pop=62, ability="shock")
add("Sawfish", "Pristis pristis", "ray", 5.0, 0.55, "estuary,armored,ambush,rare", "#8fa39d,#e0e6d9,#3c5357", "A ray with a toothed saw that slashes through schools.", pop=63, zone="reef", body="shark")
add("Skate", "Raja clavata", "ray", 1.1, 0.35, "benthic,nocturnal", "#8f9a90,#dfdfca,#43534f", "A flat, thorny glider that hunts on dark sands.", pop=57)
add("Flying Ray", "Mobula alfredi", "ray", 3.0, 0.8, "filter-feeder,migratory,playful", "#41607a,#eef2e9,#afcad4", "Leaps from the water in great, noisy, joyful arcs.", pop=71, diet="filter")

add("Bluefin Tuna", "Thunnus thynnus", "fish", 2.5, 0.98, "school,migratory,apex,warm-blooded", "#3f6d9c,#e3ecee,#1e3c5c", "A warm-blooded ocean athlete built for endless speed.", pop=86)
add("Yellowfin Tuna", "Thunnus albacares", "fish", 1.8, 0.94, "school,migratory,apex", "#5f92b8,#eef1e2,#274a66", "A golden-finned speedster of tropical seas.", pop=74)
add("Swordfish", "Xiphias gladius", "fish", 3.0, 0.95, "apex,migratory,solitary", "#6c8495,#e0e8e6,#294252", "A billfish that slashes at prey with a heated sword.", pop=80)
add("Blue Marlin", "Makaira nigricans", "fish", 4.0, 0.93, "apex,migratory,solitary", "#436d9f,#dbe7e6,#203d5c", "The legendary trophy of the open blue water.", pop=79)
add("Sailfish", "Istiophorus platypterus", "fish", 2.8, 0.97, "school,apex,fast", "#4d86b3,#e7eeee,#264663", "The fastest fish in the sea, with a great dorsal sail.", pop=77)
add("Mahi Mahi", "Coryphaena hippurus", "fish", 1.2, 0.9, "school,curious,migratory", "#4aa3c4,#f2cd5c,#25566e", "A flashing rainbow hunter that follows floating shade.", pop=81)
add("Wahoo", "Acanthocybium solandri", "fish", 1.7, 0.92, "solitary,apex,fast", "#7d9ba8,#e2ebe4,#2b4654", "A torpedo of the reef edge, built for sudden bursts.", pop=68)
add("Barracuda", "Sphyraena barracuda", "fish", 1.8, 0.85, "school,ambush,apex", "#829a9a,#dfe6d8,#314b52", "A silver ambusher with a mouth full of glass teeth.", pop=78)
add("Grouper", "Epinephelus merra", "reeffish", 0.8, 0.48, "ambush,territorial,solitary", "#9c8462,#e0cba1,#3c5050", "A heavy reef resident with a huge, patient mouth.", pop=72)
add("Snapper", "Lutjanus campechanus", "reeffish", 0.9, 0.6, "school,nocturnal", "#d8765f,#f2d5b8,#3c5a63", "A red reef fish that feeds after the sun goes down.", pop=70)
add("Sardine", "Sardina pilchardus", "fish", 0.2, 0.6, "school,filter-feeder", "#8fb0bd,#f0f2e6,#396070", "A small silver fish whose schools move like one animal.", pop=74, diet="plankton")
add("Anchovy", "Engraulis encrasicolus", "fish", 0.15, 0.6, "school,filter-feeder", "#9ab8c0,#f1f0df,#3a5b69", "The tiny silver thread that holds food chains together.", pop=68, diet="plankton")
add("Flying Fish", "Exocoetus volitans", "fish", 0.25, 0.8, "school,gliding", "#5d92b6,#eef2ec,#264b65", "Escapes predators by gliding long distances above the waves.", pop=73)
add("Needlefish", "Belonidae belone", "fish", 0.7, 0.78, "school,ambush", "#8eb4bd,#e9efdf,#395b64", "A long silver needle that skips at the surface.", pop=58)
add("Tarpon", "Megalops atlanticus", "fish", 2.0, 0.74, "school,air-breather,estuary", "#a8bec2,#f0efdf,#3c5b63", "A silver giant that rolls at the surface to breathe.", pop=69, zone="reef")
add("Bonefish", "Albula vulpes", "fish", 0.7, 0.7, "school,benthic", "#a9b9ae,#e6ebd6,#3d5c5b", "The ghost of the flats, shy and lightning quick.", pop=60, zone="reef")
add("Seahorse", "Hippocampus kuda", "seahorse", 0.2, 0.1, "camouflage,territorial,monogamous", "#e8c465,#f6e6b4,#4f7b72", "A upright little rider whose males carry the young.", pop=87)
add("Pipefish", "Syngnathus acus", "seahorse", 0.35, 0.16, "camouflage,monogamous", "#a2b487,#e0e5c6,#42605a", "A seahorse stretched into a twig, with a brood pouch.", pop=63)
add("Oarfish", "Regalecus glesne", "eel", 8.0, 0.2, "deep-sea,solitary,rare", "#c6d3d3,#f0f3ea,#4a5e69", "The long, ribbon-like creature behind sea-serpent stories.", pop=71, zone="deep", depth=[100, 1000])
add("Mediterranean Moray", "Muraena helena", "eel", 1.5, 0.45, "ambush,solitary", "#8a7a58,#cfc09a,#344840", "A crevice hunter with a second pharyngeal jaw.", pop=66)

add("Moon Jelly", "Aurelia aurita", "jelly", 0.3, 0.18, "drifting,translucent,school", "#bcd9e0,#eef7f5,#88b7c4", "A drifting moon of glass, pulsing in the shallows.", pop=84)
add("Lion's Mane Jelly", "Cyanea capillata", "jelly", 2.0, 0.15, "drifting,venomous,translucent", "#c98f8f,#f2d9d0,#6f8fa4", "A cold-water giant with trailing golden tentacles.", pop=76, zone="polar")
add("Box Jellyfish", "Chironex fleckeri", "jelly", 0.3, 0.28, "drifting,venomous,translucent", "#a8c6d0,#eaf3ef,#5f86a0", "The most venomous jelly: beautiful, and best left alone.", pop=80, zone="reef", ability="shock")
add("Portuguese Man o' War", "Physalia physalis", "jelly", 1.0, 0.12, "drifting,venomous,colonial", "#7fa7c4,#e2d8c8,#b77fa0", "Not one animal but a colony sailing on a gas-filled float.", pop=82, body="jelly")
add("Comb Jelly", "Mnemiopsis leidyi", "jelly", 0.15, 0.22, "drifting,translucent,bioluminescent", "#b7d8e8,#f0e6f2,#79a6c8", "Rows of beating cilia scatter rainbows as it swims.", pop=72, ability="glow")
add("Crystal Jelly", "Aequorea victoria", "jelly", 0.12, 0.17, "drifting,translucent,bioluminescent", "#bfe8e2,#f2fbf5,#7fc4c0", "Glows green; its protein lit up modern biology.", pop=70, ability="glow")
add("Atolla Jelly", "Atolla wyvillei", "deepjelly", 0.15, 0.16, "bioluminescent,drifting", "#6a4d78,#e0688f,#23354f", "Sounds a burglar alarm of blue light when attacked.", pop=64)
add("Immortal Jellyfish", "Turritopsis dohrnii", "jelly", 0.05, 0.1, "regenerates,translucent,rare", "#c8e2dd,#f4f5df,#85b6b4", "Can turn back its own life cycle when injured.", pop=78)
add("Crown Jellyfish", "Periphylla periphylla", "deepjelly", 0.3, 0.18, "bioluminescent,nocturnal", "#8d4b6a,#d88aa0,#263c54", "A deep red hood that rises each night to feed.", pop=56)

add("Giant Pacific Octopus", "Enteroctopus dofleini", "octopus", 4.5, 0.55, "camouflage,solitary,curious,armored", "#b5654f,#e0a184,#3f5460", "A gentle, problem-solving giant with three hearts.", pop=93, ability="ink")
add("Blue-ringed Octopus", "Hapalochlaena lunulata", "octopus", 0.2, 0.5, "venomous,camouflage,solitary", "#d8b45c,#e8e2c2,#2f6f9c", "Tiny, beautiful, and carrying enough venom to kill a human.", pop=83, ability="ink")
add("Common Octopus", "Octopus vulgaris", "octopus", 1.2, 0.6, "camouflage,curious,solitary", "#b8846b,#e5c3a4,#405663", "A master of disguise that can solve puzzles and open jars.", pop=90, ability="ink")
add("Dumbo Octopus", "Grimpoteuthis bathynectes", "octopus", 0.3, 0.35, "deep-sea,drifting,rare,gentle", "#b58fa4,#e8d2dc,#4a4a6a", "The flapping-ear octopus of the abyss, drifting in silence.", pop=77, zone="deep", depth=[1000, 4000], ability="glow")
add("Vampire Squid", "Vampyroteuthis infernalis", "squid", 0.3, 0.4, "bioluminescent,deep-sea,solitary", "#7d3548,#c06a78,#24384f", "Neither squid nor octopus: a cloak of darkness in midwater.", pop=74, zone="deep", depth=[600, 3000], ability="glow")
add("Giant Squid", "Architeuthis dux", "squid", 12.0, 0.7, "deep-sea,solitary,rare,apex", "#9c5660,#dfb4a4,#263a50", "The legendary kraken, with eyes the size of dinner plates.", pop=92, zone="deep", depth=[300, 2000], ability="ink")
add("Colossal Squid", "Mesonychoteuthis hamiltoni", "squid", 14.0, 0.6, "deep-sea,solitary,rare,apex", "#8d4f5e,#d4a89c,#25374a", "The largest invertebrate, with rotating hooks on its arms.", pop=78, zone="deep", depth=[500, 3000], ability="ink")
add("Cuttlefish", "Sepia officinalis", "squid", 0.6, 0.55, "camouflage,curious,chromatophore", "#8d8a72,#e0d3ae,#3a5560", "Changes colour and texture faster than any other animal.", pop=85, ability="ink")
add("Nautilus", "Nautilus pompilius", "squid", 0.2, 0.3, "armored,nocturnal,rare", "#d8c49c,#f3e8cd,#5c6f72", "A living chambered fossil with a buoyant spiral shell.", pop=75, body="clam")
add("Firefly Squid", "Watasenia scintillans", "squid", 0.07, 0.5, "bioluminescent,school,migratory", "#7a92c8,#d9e2f0,#2b3d68", "Lights up whole bays in Japan like living stars.", pop=73, zone="deep", ability="glow")

add("Green Sea Turtle", "Chelonia mydas", "turtle", 1.2, 0.6, "herbivore,migratory,gentle", "#6e9c6f,#d9d6a2,#3c5f55", "A ancient grazer that returns to its birth beach to nest.", pop=94)
add("Loggerhead Sea Turtle", "Caretta caretta", "turtle", 1.1, 0.58, "migratory,armored", "#a87451,#e2c79b,#405c55", "A big-headed turtle that crushes shellfish with its jaws.", pop=82)
add("Leatherback Sea Turtle", "Dermochelys coriacea", "turtle", 2.0, 0.64, "migratory,cold-adapted,deep-diver", "#3c5466,#c9d6cf,#6e8790", "The deepest diving turtle, feeding on jellyfish far below.", pop=86, depth=[0, 1200])
add("Hawksbill Sea Turtle", "Eretmochelys imbricata", "turtle", 0.9, 0.55, "reef,herbivore,rare", "#b07a45,#f0d29a,#3f5c58", "A reef specialist with a beak for sponges.", pop=78)
add("Kemp's Ridley", "Lepidochelys kempii", "turtle", 0.75, 0.55, "migratory,rare", "#8c9c79,#d9dbb2,#3d5a54", "The smallest and most endangered sea turtle.", pop=64)

add("Bottlenose Dolphin", "Tursiops truncatus", "dolphin", 3.0, 0.9, "playful,school,curious,sonar", "#8fb3c4,#e8f0ee,#375768", "A curious, laughing twin-brained traveller of the seas.", pop=97, ability="sonar")
add("Orca", "Orcinus orca", "dolphin", 6.0, 0.88, "apex,school,migratory,playful", "#2f3b47,#f2f4ee,#8fa8b4", "A black-and-white apex predator with cultures and dialects.", pop=98, ability="sonar")
add("Humpback Whale", "Megaptera novaeangliae", "whale", 14.0, 0.5, "migratory,playful,song", "#5c7488,#e0e9e8,#2b4557", "Sings long songs and breaches like a flying mountain.", pop=96, ability="sonar")
add("Blue Whale", "Balaenoptera musculus", "whale", 27.0, 0.48, "migratory,filter-feeder,gentle", "#5f7f93,#dfe9e7,#294758", "The largest animal that has ever lived, feeding on krill.", pop=98, ability="sonar")
add("Sperm Whale", "Physeter macrocephalus", "whale", 16.0, 0.45, "deep-diver,solitary,sonar", "#6b7180,#dbe0dc,#2b3c4c", "A deep-diving giant with the loudest voice on Earth.", pop=89, depth=[0, 2500], ability="sonar")
add("Beluga Whale", "Delphinapterus leucas", "whale", 4.0, 0.6, "playful,school,cold-adapted,sonar", "#dfe9e8,#f6f8f3,#9fbcc4", "The smiling white whale of the Arctic ice.", pop=90, zone="polar", ability="sonar")
add("Narwhal", "Monodon monoceros", "whale", 4.5, 0.62, "cold-adapted,school,migratory", "#9bb0b5,#e8e3d2,#405d6a", "A unicorn of the ice with a long, sensitive tusk.", pop=93, zone="polar", ability="sonar")
add("Pilot Whale", "Globicephala melas", "dolphin", 5.0, 0.68, "school,migratory,sonar", "#4c5f6a,#dfe3d8,#293c47", "A large, stable dolphin that rarely leaves its family.", pop=70, ability="sonar")
add("Gray Whale", "Eschrichtius robustus", "whale", 13.0, 0.45, "migratory,benthic", "#7b8790,#dfe0d3,#3d5059", "Makes the longest yearly migration of any mammal.", pop=82, ability="sonar")
add("Minke Whale", "Balaenoptera acutorostrata", "whale", 8.0, 0.6, "migratory,filter-feeder", "#6d8592,#e2eae4,#2c4956", "The smallest rorqual, quick and inquisitive.", pop=71, ability="sonar")
add("Harbor Porpoise", "Phocoena phocoena", "dolphin", 1.6, 0.65, "school,sonar,cold-adapted", "#8b9ba4,#e0e7e4,#364d59", "A shy, small cetacean that echolocates constantly.", pop=68, zone="polar", ability="sonar")
add("Harbor Seal", "Phoca vitulina", "seal", 1.6, 0.6, "curious,air-breather,coastal", "#a8a792,#e2ddc4,#3d5153", "A spotted, expressive seal that lounges on rocks.", pop=84)
add("Sea Lion", "Zalophus californianus", "seal", 2.2, 0.68, "school,playful,air-breather", "#b18a66,#e4c8a2,#3d4f52", "Loud, social, and surprisingly agile on land.", pop=81)
add("Walrus", "Odobenus rosmarus", "seal", 3.0, 0.45, "armored,social,air-breather,cold-adapted", "#b08c72,#e3cbb2,#3d4f55", "A tusked giant of the ice, using whiskers to find clams.", pop=87, zone="polar")
add("Leopard Seal", "Hydrurga leptonyx", "seal", 3.2, 0.72, "apex,solitary,cold-adapted", "#86939c,#dde2dc,#2e4653", "A powerful Antarctic hunter with a reptilian smile.", pop=74, zone="polar")
add("Sea Otter", "Enhydra lutris", "seal", 1.2, 0.6, "playful,tool-use,curious", "#8b6b50,#dfc3a2,#3c4f4c", "Holds hands while sleeping and cracks shellfish on stones.", pop=91, zone="reef")
add("Manatee", "Trichechus manatus", "seal", 3.0, 0.35, "herbivore,gentle,estuary", "#8f9a8b,#dbdfc8,#3d5451", "A slow, gentle sea cow that grazes river grass.", pop=79, zone="reef")
add("Emperor Penguin", "Aptenodytes forsteri", "bird", 1.1, 0.78, "school,cold-adapted,air-breather", "#2f3c4a,#f2efe2,#e6b84f", "The deep-diving penguin that survives the polar winter.", pop=86, zone="polar")
add("Adelie Penguin", "Pygoscelis adeliae", "bird", 0.7, 0.72, "school,cold-adapted,air-breather", "#2b3b48,#f4f2e8,#3d5260", "A tuxedoed clown of the Antarctic ice.", pop=72, zone="polar")

add("Anglerfish", "Melanocetus johnsonii", "deep", 0.2, 0.22, "bioluminescent,ambush,solitary", "#5d5566,#d2c2c4,#1f2c3e", "A glowing lure in the dark, and a mouth full of needles.", pop=91, ability="glow")
add("Gulper Eel", "Eurypharynx pelecanoides", "deep", 1.0, 0.25, "deep-sea,bioluminescent,solitary", "#7d5c6c,#cfb3b6,#22324a", "A living net with a huge mouth and a whipping tail.", pop=70, body="eel", ability="glow")
add("Viperfish", "Chauliodus sloani", "deep", 0.3, 0.4, "bioluminescent,ambush,deep-sea", "#5c6a80,#c8d0d6,#1f3045", "Long fangs and glowing photophores along its sides.", pop=76, ability="glow")
add("Lanternfish", "Myctophum punctatum", "deep", 0.1, 0.45, "bioluminescent,school,migratory", "#6a7b96,#dce3e6,#27384f", "One of the most abundant vertebrates, rising each night.", pop=69, ability="glow")
add("Hatchetfish", "Argyropelecus gigas", "deep", 0.12, 0.35, "bioluminescent,school,deep-sea", "#7d8a9c,#dfe5e4,#2a3a50", "A silvery disk with lights tuned to vanish from below.", pop=62, ability="glow")
add("Barreleye", "Macropinna microstoma", "deep", 0.15, 0.25, "deep-sea,solitary,rare", "#8fa8ad,#e4e8dc,#2b4352", "A fish with a transparent head and upward-looking eyes.", pop=75, ability="glow")
add("Blobfish", "Psychrolutes marcidus", "deep", 0.3, 0.12, "deep-sea,solitary,gentle", "#c9a0a4,#e8d1cf,#5a6b73", "The sad-faced deep fish, actually fine where it lives.", pop=88, depth=[600, 1200])
add("Snailfish", "Liparis liparis", "deep", 0.2, 0.25, "benthic,deep-sea,gentle", "#c7b3a0,#eee2ca,#4a5b63", "A soft, tadpole-like fish of the cold deep floor.", pop=60, zone="polar")
add("Hadal Snailfish", "Pseudoliparis swirei", "deep", 0.29, 0.2, "deep-sea,rare,soft", "#c9b8a5,#eee4cf,#4a5b68", "The deepest living fish ever filmed, beyond ten kilometres.", pop=68, depth=[6000, 8200])
add("Dragonfish", "Grammatostomias flagellibarba", "deep", 0.3, 0.35, "bioluminescent,ambush,deep-sea", "#66546e,#d2bcc4,#202d42", "Produces red light invisible to almost every other eye.", pop=63, ability="glow")
add("Giant Isopod", "Bathynomus giganteus", "isopod", 0.4, 0.22, "benthic,scavenger,armored", "#b69a7c,#e0cbab,#3d4a4c", "A giant woodlouse that feasts on whatever sinks.", pop=80, ability="shield")
add("Discovery's Dumbo Octopus", "Grimpoteuthis discoveryi", "octopus", 0.25, 0.32, "deep-sea,drifting,rare", "#a789a2,#e0cbd8,#424a68", "Flaps ear-like fins over the abyssal plain.", pop=61, zone="deep", depth=[1500, 4500], ability="glow")
add("Antarctic Krill", "Euphausia superba", "shrimp", 0.06, 0.3, "school,filter-feeder,cold-adapted", "#dd8d78,#f5d4bd,#2d5c72", "The tiny shrimp that holds up the whole polar food web.", pop=73, zone="polar")
add("Ice Fish", "Chaenocephalus aceratus", "polar", 0.5, 0.4, "cold-adapted,benthic", "#c3d0cf,#eef2e9,#4d6a74", "Has clear blood and no red cells, thanks to antifreeze.", pop=67)
add("Arctic Cod", "Boreogadus saida", "polar", 0.25, 0.55, "school,cold-adapted", "#9ab5bd,#e7eee9,#3a5767", "The key link between Arctic ice and every predator.", pop=64)
add("Bowhead Whale", "Balaena mysticetus", "whale", 15.0, 0.4, "cold-adapted,migratory,filter-feeder", "#5e6f7d,#dfe6e2,#2b404e", "Lives two centuries under the Arctic ice.", pop=76, zone="polar", ability="sonar")

add("Opah", "Lampris guttatus", "fish", 1.5, 0.7, "solitary,deep-diver,warm-blooded", "#c46a6a,#f0d2b8,#2c5c78", "A round, iridescent moonfish with a warm body in cold water.", pop=66)
add("Ocean Sunfish", "Mola mola", "fish", 2.5, 0.32, "solitary,drifting", "#8fa6a8,#e2e7da,#344e5c", "The heaviest bony fish, basking sideways at the surface.", pop=88)
add("Pompano", "Trachinotus ovatus", "fish", 0.5, 0.72, "school,coastal", "#d4c275,#f1e4bd,#3c5d68", "A silver flash along sandy shores.", pop=60)
add("Crevalle Jack", "Caranx hippos", "fish", 0.9, 0.8, "school,apex", "#8fb0b0,#e8ead9,#2e4f5c", "A powerful schooling predator of warm coasts.", pop=62)
add("Giant Trevally", "Caranx ignobilis", "fish", 1.4, 0.84, "solitary,apex,reef", "#9db2ab,#e6e6d0,#334f55", "The big, brooding bull of the reef passes.", pop=64, zone="reef")
add("Snook", "Centropomus undecimalis", "fish", 1.1, 0.68, "estuary,school", "#a9b9af,#e7eadb,#3d5b5c", "A line-sided hunter of mangrove channels.", pop=61, zone="reef")
add("Mullet", "Mugil cephalus", "fish", 0.7, 0.62, "school,estuary,detritivore", "#9db0ac,#e4e8d8,#3c5757", "The grey mullet sifts the bottom wherever it goes.", pop=63, zone="reef")
add("Wrasse", "Labrus bergylta", "reeffish", 0.6, 0.5, "territorial,curious", "#a985a2,#e8d4c8,#3d5c62", "A colourful reef busybody that changes sex with age.", pop=67)
add("Damselfish", "Pomacentrus pavo", "reeffish", 0.12, 0.4, "territorial,school", "#6b9fc2,#dfe8e4,#2d5570", "Tiny, bold, and fiercely defensive of a patch of coral.", pop=64)
add("Anthias", "Pseudanthias squamipinnis", "reeffish", 0.15, 0.5, "school,filter-feeder", "#e08ba0,#f4d8d0,#4a6a8c", "A living pink cloud above the reef slope.", pop=66)
add("Blenny", "Blennius ocellaris", "reeffish", 0.15, 0.35, "benthic,territorial,curious", "#b2a17a,#e4d8b2,#3f5552", "A perched little reef character with a comical face.", pop=62)
add("Goby", "Gobius niger", "reeffish", 0.12, 0.35, "benthic,symbiotic", "#9b9c86,#dedbc1,#3f5353", "A bottom-sitter that shares a burrow with a shrimp.", pop=63)
add("Jawfish", "Opistognathus aurifrons", "reeffish", 0.18, 0.28, "benthic,territorial", "#e8d2a0,#f4ead2,#4d6a6b", "Digs a burrow and peeks out like a yellow sentinel.", pop=60)
add("Cardinalfish", "Apogon imberbis", "reeffish", 0.15, 0.38, "nocturnal,school", "#d8786f,#f0cfb8,#3d5b66", "The father carries the eggs in his mouth.", pop=59)
add("Squirrelfish", "Holocentrus adscensionis", "reeffish", 0.3, 0.48, "nocturnal,school", "#d76b64,#f0c9b2,#3b535f", "A red, spiny reef fish that hunts after dark.", pop=58)
add("Mako Shark", "Isurus oxyrinchus", "shark", 3.5, 0.96, "apex,migratory,fast", "#7fa2ad,#e6eeeb,#2a4955", "The fastest shark, leaping clear of the water.", pop=83)
add("Porbeagle Shark", "Lamna nasus", "shark", 3.0, 0.86, "apex,migratory,cold-adapted", "#839ca6,#e0e8e4,#2c4651", "A cold-water mako cousin with a white belly patch.", pop=58, zone="polar")
add("Silky Shark", "Carcharhinus falciformis", "shark", 3.0, 0.84, "school,apex,migratory", "#7e999f,#dee7e2,#314a54", "A smooth, dark shark of the open ocean.", pop=62)
add("Oceanic Whitetip", "Carcharhinus longimanus", "shark", 3.5, 0.78, "apex,curious,migratory", "#9aa9a4,#f0eee0,#3b5157", "The bold white-tipped shark that circles wrecks and rafts.", pop=76)
add("Blacktip Shark", "Carcharhinus limbatus", "shark", 2.5, 0.86, "school,apex,migratory", "#8b9fa6,#e3ebe4,#344d56", "A swift coastal shark that spins when it feeds.", pop=70, zone="reef")
add("Bonnethead Shark", "Sphyrna tiburo", "shark", 1.2, 0.7, "school,benthic", "#94a79f,#e2e7d8,#3a5353", "The smallest hammerhead, sweeping seagrass for crabs.", pop=64, zone="reef")
add("Scalloped Hammerhead", "Sphyrna lewini", "shark", 3.5, 0.84, "school,apex,migratory", "#8ea6ac,#dde8e5,#2d4852", "Gathers in huge schools around seamounts at night.", pop=73, zone="deep")
add("Pygmy Shark", "Eridacnis radcliffei", "shark", 0.24, 0.5, "deep-sea,school,small", "#7f9a9e,#dfe8df,#304b53", "One of the tiniest sharks, no bigger than a hand.", pop=55, zone="deep", depth=[200, 700])
add("Chimaera", "Chimaera monstrosa", "shark", 1.2, 0.38, "deep-sea,benthic,rare", "#a59a9b,#e0d8c8,#3a4c59", "A ghost shark with a rat-like tail and toxic spines.", pop=58, zone="deep", depth=[200, 1000], body="fish")
add("Butterfly Ray", "Gymnura micrura", "ray", 1.2, 0.42, "benthic,estuary", "#8d9d95,#e0dec7,#3d5253", "A wide, flat ray that glides over sandy bottoms.", pop=57, zone="reef")
add("Spotted Stingray", "Taeniurops meyeni", "ray", 1.8, 0.4, "benthic,ambush,venomous", "#838d88,#ded9c2,#3b4f4d", "A dark spotted ray buried to its eyes in sand.", pop=63, zone="reef")
add("Blue-spotted Stingray", "Dasyatis kuhlii", "ray", 0.7, 0.44, "benthic,venomous", "#6e8b9a,#e6deb9,#2d4d5c", "Electric-blue spots on a shy reef ray.", pop=65, zone="reef")
add("Shovelnose Ray", "Aptychotrema rostrata", "ray", 1.2, 0.46, "benthic,nocturnal", "#9aa79b,#e2e1cb,#3d5153", "A pointed-snouted ray hunting small crustaceans.", pop=54, zone="reef")
add("Right Whale", "Eubalaena glacialis", "whale", 15.0, 0.4, "migratory,filter-feeder,rare", "#5c6f7a,#dfe5df,#2a4050", "A slow, scarred giant with callus patches on its head.", pop=76, ability="sonar")
add("Fin Whale", "Balaenoptera physalus", "whale", 20.0, 0.55, "migratory,filter-feeder,fast", "#637f91,#e0e8e5,#2a4655", "The second-largest animal, built like a grey torpedo.", pop=75, ability="sonar")
add("Sei Whale", "Balaenoptera borealis", "whale", 16.0, 0.58, "migratory,filter-feeder", "#668295,#e2e9e6,#2c4957", "One of the fastest great whales.", pop=64, ability="sonar")
add("Pygmy Sperm Whale", "Kogia breviceps", "whale", 3.0, 0.45, "deep-diver,solitary,sonar", "#717f8b,#dde2dd,#2c3f4d", "A small, secretive whale with a spermaceti organ.", pop=60, depth=[0, 900], ability="sonar")
add("Common Dolphin", "Delphinus delphis", "dolphin", 2.2, 0.92, "school,playful,migratory", "#8fa9bd,#f0f0df,#e0b76b", "An hourglass-patterned dolphin that rides bow waves.", pop=80, ability="sonar")
add("Spinner Dolphin", "Stenella longirostris", "dolphin", 1.8, 0.9, "school,playful,nocturnal", "#93b0bd,#f0f2e6,#3a5a68", "Spins in the air by the dozen at dawn.", pop=72, ability="sonar")
add("Risso's Dolphin", "Grampus griseus", "dolphin", 3.2, 0.8, "school,sonar,curious", "#96a5a8,#e6e8dc,#3a5057", "A scarred, blunt-headed dolphin that eats squid.", pop=64, ability="sonar")
add("Irrawaddy Dolphin", "Orcaella brevirostris", "dolphin", 2.3, 0.7, "estuary,school,curious", "#93a8ad,#e6eadf,#3a555e", "A river dolphin with a rounded head and a smile.", pop=70, zone="reef", ability="sonar")
add("Finless Porpoise", "Neophocaena phocaenoides", "dolphin", 1.6, 0.62, "estuary,school,sonar", "#9db0b4,#e8ebe1,#3a555f", "A small, shy porpoise without a dorsal fin.", pop=63, zone="reef", ability="sonar")
add("Elephant Seal", "Mirounga leonina", "seal", 4.5, 0.5, "deep-diver,territorial", "#9c927f,#ded8c0,#3d4f53", "The largest seal, with a trunk-like nose and deep dives.", pop=72, zone="polar", depth=[0, 2000])
add("Ringed Seal", "Pusa hispida", "seal", 1.3, 0.55, "cold-adapted,air-breather", "#9daaa4,#e3e6d8,#3c5255", "Keeps breathing holes open in the Arctic ice.", pop=62, zone="polar")
add("Fur Seal", "Arctocephalus pusillus", "seal", 1.8, 0.66, "school,curious,air-breather", "#9c8266,#e2c9a6,#3d4f52", "A agile, noisy seal with dense waterproof fur.", pop=67)
add("Olive Ridley", "Lepidochelys olivacea", "turtle", 0.8, 0.56, "migratory,school", "#8f9c72,#d9dcb0,#3d5a54", "Arrives by the thousands to nest on tropical beaches.", pop=66)
add("Flatback Turtle", "Natator depressus", "turtle", 0.9, 0.54, "coastal,rare", "#9ba98e,#dedfc0,#3e5a55", "An Australian turtle with a flat, soft shell.", pop=58)
add("Humboldt Squid", "Dosidicus gigas", "squid", 2.0, 0.86, "school,apex,migratory", "#a2525c,#e2b0a2,#263a4f", "The red devil of the Pacific, hunting in packs.", pop=75, zone="deep", ability="ink")
add("Market Squid", "Doryteuthis opalescens", "squid", 0.3, 0.7, "school,migratory", "#a8b6bd,#eef0e6,#35536a", "Giant spawning swarms lights up moonlit bays.", pop=61)
add("Flamboyant Cuttlefish", "Metasepia pfefferi", "squid", 0.08, 0.4, "camouflage,venomous,rare", "#e06a45,#f2c46b,#2d4a63", "A walking, flashing jewel of the reef floor.", pop=72, zone="reef", ability="ink")
add("Argonaut", "Argonauta argo", "squid", 0.3, 0.35, "drifting,symbiotic", "#d8c3a4,#f2e6cf,#556f76", "The female carries her eggs in a paper-thin shell.", pop=60, body="clam")
add("Japanese Spider Crab", "Macrocheira kaempferi", "crab", 3.5, 0.22, "benthic,armored,scavenger", "#c47a5c,#ebbb94,#334b52", "A crab with a leg span wider than a person is tall.", pop=78, zone="deep", depth=[100, 600])
add("Decorator Crab", "Maia squinado", "crab", 0.5, 0.3, "camouflage,benthic", "#a8785c,#dfc09a,#3c5050", "Dresses itself in seaweed and sponges to disappear.", pop=64, zone="reef")
add("Fiddler Crab", "Uca pugilator", "crab", 0.06, 0.4, "territorial,social", "#c86b4f,#efc799,#3e5b53", "Waves one enormous claw to woo and warn.", pop=67, zone="reef")
add("Barnacle", "Semibalanus balanoides", "crab", 0.05, 0.005, "filter-feeder,armored,benthic", "#d7c9a8,#f0e4c8,#50666a", "Cements itself to a rock and combs the tide with its feet.", pop=60, zone="reef")
add("Giant Tiger Prawn", "Penaeus monodon", "shrimp", 0.3, 0.6, "school,benthic", "#9c6f55,#e6c09a,#324e56", "A large, striped prawn of warm coastal waters.", pop=61, zone="reef")
add("Crown-of-thorns Starfish", "Acanthaster planci", "echinoderm", 0.6, 0.08, "benthic,venomous,regenerates", "#b05c78,#e6b3b8,#3f4f60", "A spiny coral-eater that can reshape whole reefs.", pop=74, zone="reef")
add("Sand Dollar", "Dendraster excentricus", "echinoderm", 0.12, 0.06, "benthic,burrowing", "#c8b4a0,#eee0c8,#5b6d70", "A flat, burrowing relative of the sea urchin.", pop=64, zone="reef")
add("Brittle Star", "Ophiothrix fragilis", "echinoderm", 0.25, 0.14, "benthic,nocturnal,regenerates", "#b08ca8,#e6d0dc,#4a5a70", "Twists long arms to crawl and drops them to escape.", pop=60, zone="reef")
add("Sea Cucumber", "Holothuria tubulosa", "echinoderm", 0.4, 0.09, "benthic,detritivore,regenerates", "#b99c7c,#e4d2b2,#4a5f5b", "A slow, soft sea floor recycler that can eviscerate itself.", pop=67, zone="reef")
add("Giant Tube Worm", "Riftia pachyptila", "worm", 2.0, 0.01, "symbiotic,benthic,deep-sea", "#e2c3b0,#f4e2d2,#7a3f4d", "Lives on hydrothermal vents with no mouth or gut.", pop=76, zone="deep", depth=[1500, 3000])
add("Christmas Tree Worm", "Spirobranchus giganteus", "worm", 0.15, 0.01, "filter-feeder,symbiotic", "#d8789c,#f2c8d4,#3f7a80", "Two spiral crowns that look like tiny Christmas trees.", pop=65, zone="reef")
add("Sea Hare", "Aplysia californica", "worm", 0.6, 0.18, "herbivore,translucent", "#a87c8c,#e6c8c0,#4a6c72", "A gentle sea slug that squirts purple ink when startled.", pop=63, zone="reef")
add("Spanish Dancer", "Hexabranchus sanguineus", "worm", 0.5, 0.3, "benthic,venomous", "#cf5a5a,#f2c6b2,#3f5a66", "A huge nudibranch that swims by rippling like a dancer.", pop=69, zone="reef")
add("Upside-down Jelly", "Cassiopea andromeda", "jelly", 0.3, 0.08, "symbiotic,benthic,drifting", "#9bb9c8,#e6ebd8,#5f8fa0", "Rests upside-down in shallows so algae can photosynthesise.", pop=66, zone="reef")
add("Golden Jelly", "Mastigias papua", "jelly", 0.2, 0.13, "symbiotic,school", "#e3c26f,#f5e6b2,#6a9a9c", "A pale-gold jelly that follows the sun in a lake.", pop=64, zone="reef")
add("Sea Nettle", "Chrysaora fuscescens", "jelly", 0.6, 0.16, "drifting,venomous,school", "#c98f7c,#f1d5bd,#6f879b", "Long, russet tentacles trail like silk in the current.", pop=68)
add("Sea Pen", "Pennatula phosphorea", "anemone", 0.6, 0.01, "benthic,filter-feeder,bioluminescent", "#d5a2a2,#f0d8d2,#4f6d7a", "A feather-shaped colony rooted in soft sediment.", pop=58, ability="glow")
add("Sea Fan", "Gorgonia ventalina", "anemone", 1.2, 0.005, "filter-feeder,symbiotic", "#c87f92,#ecc2c2,#3f6f72", "A flat, lacy fan that strains the passing current.", pop=65, zone="reef")
add("Deepstaria Jelly", "Deepstaria enigmatica", "deepjelly", 0.8, 0.12, "bioluminescent,drifting,rare", "#8f7aa6,#d9c6de,#26384f", "A vast, sheet-like veil drifting in the abyss.", pop=57, ability="glow")
add("Giant Phantom Jelly", "Periphylla paradoxa", "deepjelly", 1.5, 0.13, "bioluminescent,drifting,rare", "#9b6b8a,#d9bcd0,#24364d", "A deep red ghost with trailing tentacles.", pop=59, ability="glow")
add("Bristlemouth", "Cyclothone microdon", "deep", 0.06, 0.3, "bioluminescent,school,migratory", "#7d8ca0,#dce4e6,#26384e", "Perhaps the most abundant vertebrate on Earth.", pop=56, ability="glow")
add("Black Seadevil", "Melanocetus niger", "deep", 0.25, 0.2, "bioluminescent,ambush,solitary", "#4e4a5c,#c4b5bd,#1c283b", "A tiny anglerfish with a luminous lure and huge teeth.", pop=70, ability="glow")
add("Giant Amphipod", "Alicella gigantea", "isopod", 0.3, 0.25, "benthic,scavenger,deep-sea", "#b3a48e,#e0d2b8,#3c4a51", "A giant shrimp-like scavenger of the abyssal plain.", pop=55, ability="shield")

BIO_FACTS = {
    "electroreception": "Ampullae of Lorenzini sense the weak electric fields of hidden prey.",
    "lateral_line": "A lateral line detects water movement and nearby swimming.",
    "ram_ventilation": "Ram ventilation requires steady swimming to push water over the gills.",
    "countershading": "Dark above and pale below breaks up the body outline from every angle.",
    "chromatophores": "Neural chromatophores change colour and skin texture in an instant.",
    "ink": "An ink cloud blinds predators and carries alarm cues to kin.",
    "venom": "Venomous spines or bite deliver disabling toxins.",
    "bioluminescence": "Living light lures prey, confuses predators, or signals mates.",
    "lure": "A glowing esca dangles prey within striking distance.",
    "dive_reflex": "Bradycardia and vasoconstriction conserve oxygen on deep dives.",
    "echolocation": "Echolocation paints a sound picture of the water ahead.",
    "lactation": "Mothers nurse their young with rich milk.",
    "salt_glands": "Special salt glands excrete excess seawater salts.",
    "temperature_sex": "Nest temperature determines the sex of hatchlings.",
    "male_pregnancy": "Males brood the eggs in a specialized pouch.",
    "filter_feeding": "Straining plankton from the water while swimming.",
    "cleaner_symbiosis": "Cleaners remove parasites in exchange for a safe meal.",
    "electric_organ": "Modified muscles discharge a stunning electric pulse.",
    "blue_blood": "Copper-based hemocyanin carries oxygen in cold, low-oxygen water.",
    "regeneration": "Lost limbs or damaged tissue can be regrown.",
    "ultraviolet": "Ultraviolet patterns reveal signals invisible to human eyes.",
}


def bio_functions(row):
    traits = set(row["traits"])
    group = row["group"]
    body = row["body"]
    diet = row["diet"]
    funcs = []
    if group == "Shark" or body == "ray" or body == "chimaera":
        funcs += ["electroreception", "lateral_line", "countershading"]
    if row["movement"] == "thunniform":
        funcs += ["ram_ventilation"]
    if group == "Cephalopod":
        funcs += ["chromatophores", "ink", "venom", "blue_blood"]
        if row["body"] == "squid":
            funcs += ["lateral_line"]
    if group == "Marine mammal":
        funcs += ["dive_reflex", "lactation", "countershading"]
        if row["ability"] == "sonar":
            funcs += ["echolocation"]
        if row["diet"] == "filter":
            funcs += ["filter_feeding"]
    if group == "Sea turtle":
        funcs += ["dive_reflex", "salt_glands", "temperature_sex"]
    if body == "seahorse":
        funcs += ["male_pregnancy", "chromatophores"]
    if row["name"] in ("Mantis Shrimp", "Cuttlefish", "Blue Tang", "Firefly Squid", "Emperor Penguin"):
        funcs += ["ultraviolet"]
    if "bioluminescent" in traits:
        funcs += ["bioluminescence"]
    if row["name"] in ("Anglerfish", "Black Seadevil"):
        funcs += ["lure"]
    if diet in ("filter", "plankton") or "filter-feeder" in traits:
        funcs += ["filter_feeding"]
    if row["id"] in ("cleaner-shrimp", "cleaner-fish") or "cleaner" in row["name"].lower():
        funcs += ["cleaner_symbiosis"]
    if "electric" in traits or row["ability"] == "shock" and group == "Ray":
        funcs += ["electric_organ"]
    if "venomous" in traits:
        funcs += ["venom"]
    if "regenerates" in traits:
        funcs += ["regeneration"]
    if "camouflage" in traits:
        funcs += ["countershading"]
    if body == "jelly":
        funcs += ["venom"]
    if group in ("Reef fish", "Fish", "Deep-sea fish", "Polar fish", "Eel") or body in ("fish", "eel"):
        funcs += ["lateral_line", "countershading"]
    if group in ("Crustacean", "Echinoderm", "Mollusc", "Worm", "Cnidarian"):
        funcs += ["regeneration", "countershading"]
    if group == "Seabird":
        funcs += ["dive_reflex", "countershading"]
    if not funcs:
        funcs = ["countershading"]
    row["bioFunctions"] = list(dict.fromkeys(funcs))
    row["bioNotes"] = [BIO_FACTS[key] for key in row["bioFunctions"] if key in BIO_FACTS]


for row in SPECIES:
    bio_functions(row)
    seed = int(hashlib.sha256(row["id"].encode()).hexdigest()[:8], 16)
    jitter = ((seed % 1000) / 1000 - 0.5)
    traits = set(row["traits"])
    size = row["size"]
    armor = 1.0 if "armored" in traits else 0.0
    deep = 1.0 if row["zone"] == "deep" else 0.0
    apex = 1.0 if "apex" in traits else 0.0
    air = 1.0 if "air-breather" in traits else 0.0
    row["stats"] = {
        "health": round(38 + size * 4 + armor * 16 + apex * 20 + deep * 8),
        "stamina": round(70 + row["speed"] * 55 + jitter * 10),
        "oxygen": round(95 + deep * 75 - air * 35 + jitter * 8),
        "acceleration": round(14 + row["speed"] * 24 + jitter * 3),
        "turnRate": round(1.5 + (1.0 - min(size, 8) / 12) * 1.5 + (-0.5 if row["body"] == "jelly" else 0), 2),
        "buoyancy": round(0.5 + (0.5 if row["body"] in ("jelly", "clam", "anemone") else 0) - air * 0.35 + jitter * 0.1, 2),
        "sense": round(60 + apex * 18 + (18 if "sonar" in traits else 0) + jitter * 8),
        "abilityCooldown": round(2.5 + size * 0.12 - row["speed"] * 0.5, 2),
    }
    row["behavior"] = {
        "social": 0.85 if "school" in traits or "colonial" in traits else (0.15 if "solitary" in traits else 0.45),
        "aggression": 0.8 if apex else (0.55 if "ambush" in traits else 0.18),
        "curiosity": 0.85 if "curious" in traits or "playful" in traits else 0.35,
        "territorial": 0.8 if "territorial" in traits else 0.2,
        "diel": "nocturnal" if "nocturnal" in traits else ("diurnal" if "herbivore" in row["diet"] else "cathemeral"),
    }
    row["unlock"] = max(0, min(12, (100 - row["popularity"]) // 8))
    row["habitat"] = {
        "reef": "Tropical reef & shallows",
        "open": "Open blue water",
        "deep": "Twilight & abyssal depths",
        "polar": "Cold polar seas",
    }[row["zone"]]

catalog = {
    "version": 1,
    "worldSeed": 20261127,
    "creatures": sorted(SPECIES, key=lambda r: -r["popularity"]),
}

(OUT / "creatures.json").write_text(json.dumps(catalog, separators=(",", ":")))

scales = {
    "pentatonic": [0, 2, 4, 7, 9],
    "lydian": [0, 2, 4, 6, 7, 9, 11],
    "minorPentatonic": [0, 3, 5, 7, 10],
    "roots": {"reef": 220.0, "open": 174.61, "deep": 130.81, "polar": 196.0},
    "bpm": {"reef": 84, "open": 76, "deep": 64, "polar": 72},
}
(OUT / "scales.json").write_text(json.dumps(scales, separators=(",", ":")))

bio_tuning = {
    "electroreception": {"sense": 28, "preyBonus": 0.25, "detection": 46},
    "lateral_line": {"sense": 12},
    "echolocation": {"sense": 38},
    "countershading": {"detection": 18, "camouflage": 0.45},
    "chromatophores": {"camouflage": 1.0},
    "dive_reflex": {"oxygenFactor": 0.45, "depthGate": 55, "speedGate": 4},
    "ram_ventilation": {"oxygenFactor": 1.8, "speedGate": 2.5},
    "blue_blood": {"oxygenFactor": 0.82, "depthGate": 90},
    "lure": {"range": 34, "foodInterval": 0.7},
    "filter_feeding": {"foodBonus": 0.2, "speedGate": 2},
    "electric_organ": {"shockRange": 28, "attackRange": 7},
    "venom": {"damageMultiplier": 1.6},
    "regeneration": {"regenMultiplier": 1.6},
    "lactation": {"bondBonus": 1.4},
    "male_pregnancy": {"bondBonus": 1.4},
    "cleaner_symbiosis": {"healRange": 12},
}
(OUT / "biology.json").write_text(json.dumps(bio_tuning, separators=(",", ":")))

gameplay_tuning = {
    "feel": {
        "hitstopEat": 0.05,
        "hitstopDiscover": 0.09,
        "hitstopBond": 0.12,
        "hitstopDamage": 0.08,
        "shakeDecay": 2.2,
        "shakeMax": 0.45,
        "shakeScale": 0.35,
    },
    "camera": {
        "followRate": 3.4,
        "zoomStep": 0.012,
        "zoomMin": 4,
        "zoomMax": 32,
        "height": 2.4,
    },
    "needs": {
        "hungerDrain": 0.18,
        "surfaceRefill": 46,
        "passiveFood": 1.8,
        "restStamina": 6,
        "hungerSpeedDrain": 0.006,
        "earlyGrowthHungerScale": 0.7,
        "earlyGrowthOxygenScale": 0.85,
        "airBreatherDrain": 1.2,
        "airBreatherSpeedDrain": 0.035,
        "ramOxygenMoving": 9,
        "ramOxygenStill": -3,
        "ramOxygenPassive": 5.5,
        "oxygenStressPenalty": 7,
        "passiveFoodBonusScale": 4,
        "boostStaminaDrain": 13,
        "boostStaminaSpeedRelief": 5,
        "staminaRecovery": 7.5,
        "staminaRecoveryThunniform": 10,
        "benthicStaminaRecovery": 2.5,
        "benthicHungerDrain": 0.4,
        "healthyHunger": 35,
        "healthyOxygenFraction": 0.35,
        "healthyStress": 0.4,
        "healthyRegen": 1.6,
        "unhealthyRegenDrain": 0.5,
        "starvationDamage": 3,
        "suffocationDamage": 9,
    },
    "movement": {
        "speedScale": 12,
        "baseSpeed": 1.4,
        "accelerationScale": 12,
        "turnScale": 0.75,
        "boostScale": 1.6,
        "styles": {
            "thunniform": {"cruise": 1.18, "boost": 1.75, "buoyancy": 0},
            "anguilliform": {"cruise": 0.82, "boost": 1.5, "buoyancy": -0.02},
            "pulsing": {"cruise": 0.55, "boost": 2.1, "buoyancy": 0.16},
            "jet": {"cruise": 0.7, "boost": 2.3, "buoyancy": 0.05},
            "gliding": {"cruise": 0.95, "boost": 1.35, "buoyancy": 0.11},
            "paddling": {"cruise": 0.88, "boost": 1.5, "buoyancy": 0.06},
            "walking": {"cruise": 0.42, "boost": 1.2, "buoyancy": -0.22},
            "crawling": {"cruise": 0.42, "boost": 1.2, "buoyancy": -0.22},
            "drifting": {"cruise": 0.35, "boost": 1.4, "buoyancy": 0.09},
            "undulate": {"cruise": 0.9, "boost": 1.6, "buoyancy": 0},
        },
    },
    "abilities": {
        "durations": {"camouflage": 7, "shield": 6, "default": 3.2},
        "cooldownScale": 1,
        "eatCooldown": 0.35,
    },
    "progression": {
        "globalTiers": [0, 250, 800, 1800, 3600, 7000],
        "creatureRanks": [0, 80, 220, 480, 900],
        "xp": {"eat": 1, "discover": 25, "depth": 1, "photo": 8, "bond": 40, "bio": 6},
        "rankBonus": 0.15,
    },
}
(OUT / "gameplay.json").write_text(json.dumps(gameplay_tuning, separators=(",", ":")))

bio_feedback = {
    "electroreception": ("conditional", "pulse", "⌁ hidden prey sensed", "#bff4e8"),
    "lateral_line": ("passive", "ripple", "≈ current felt", "#8fd9c4"),
    "ram_ventilation": ("conditional", "stream", "➤ ram ventilating", "#bfe8f5"),
    "countershading": ("passive", "shade", "◐ outline broken", "#c8d8d2"),
    "chromatophores": ("active", "shimmer", "✿ colours shift", "#f2c47b"),
    "ink": ("active", "ink", "☁ trail hidden", "#26384a"),
    "venom": ("conditional", "spark", "✣ venom delivered", "#d9a2e8"),
    "bioluminescence": ("passive", "spark", "✧ living light", "#a8f7d8"),
    "lure": ("active", "bloom", "⊙ prey drawn to the light", "#f3d999"),
    "dive_reflex": ("conditional", "heart", "♡ oxygen conserved", "#8fd9c4"),
    "echolocation": ("active", "sonar", "◉ echo pulse", "#bff4e8"),
    "lactation": ("conditional", "warm", "♒ young nourished", "#f5d7c8"),
    "salt_glands": ("passive", "stream", "◇ salt flushed", "#e8f0d8"),
    "temperature_sex": ("passive", "shade", "☀ warm nesting grounds", "#f7d999"),
    "male_pregnancy": ("conditional", "warm", "♂ brood pouch full", "#f5d7c8"),
    "filter_feeding": ("passive", "stream", "⋮ plankton sifted", "#bfe8c8"),
    "cleaner_symbiosis": ("conditional", "spark", "✚ parasites removed", "#b6f0d0"),
    "electric_organ": ("active", "shock", "⚡ pulse released", "#9ad8ff"),
    "blue_blood": ("passive", "shade", "● hemocyanin active", "#8fbddc"),
    "regeneration": ("passive", "spark", "↻ tissue restored", "#b6f0d0"),
    "ultraviolet": ("passive", "shimmer", "✴ hidden signals seen", "#c9a8f0"),
}
(OUT / "bio-feedback.json").write_text(json.dumps({
    key: {"activation": value[0], "effect": value[1], "label": value[2].split(" ", 1)[1], "message": value[2], "color": value[3]}
    for key, value in bio_feedback.items()
}, separators=(",", ":")))

print(f"generated {len(SPECIES)} creatures, {OUT / 'creatures.json'}")
print(f"zones: " + ", ".join(f"{z}={sum(1 for r in SPECIES if r['zone'] == z)}" for z in ["reef", "open", "deep", "polar"]))
print(f"bodies: {len(set(r['body'] for r in SPECIES))}, abilities: {len(set(r['ability'] for r in SPECIES))}")
