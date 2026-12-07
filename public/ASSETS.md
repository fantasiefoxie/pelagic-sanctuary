# Asset provenance (public/assets)

Downloaded 2026-12-07 from Hugging Face datasets listed below. All repos report licence `cc0-1.0` in their HF card/API metadata at download time. No attribution is required for CC0 assets; attribution: none (CC0) is recorded per row regardless.

Verification: every file below was checked on disk for existence, size > 0, exact size match against the HF `?blobs=true` API listing, and magic bytes (GLB `glTF`, WAV `RIFF`, MP3 `ID3` or `0xFFEx`, WEBP `RIFF....WEBP`, EXR `76 2F 31 01`). 145 asset files, 6,098,917 bytes total under `public/assets/` at verification time (ASSETS.md itself is not under `public/assets/`). Note: the 12 fish GLBs were initially downloaded from the `mobile/` tier, then swapped to the `objects/` tier (WebP textures, Meshopt-only loader — no KTX2 transcoder needed; see the tier note below). Totals reflect the `objects/` files on disk.

## HughXuechen/fsd50k-cc0-curated-v1

Repo: https://huggingface.co/datasets/HughXuechen/fsd50k-cc0-curated-v1

| Local path | Original HF path | Size (bytes) | Licence | Attribution required | Notes |
|---|---|---:|---|---|---|
| `public/assets/audio/ocean-waves-loop.wav` | `fsd50k_preprocessed/88168.wav` | 1058478 | cc0-1.0 | none (CC0) | Ocean waves loop |
| `public/assets/audio/bubble-gurgle.wav` | `fsd50k_preprocessed/423959.wav` | 686158 | cc0-1.0 | none (CC0) | Bubble gurgle |

## flreey/sfxmint-cc0-sound-effects

Repo: https://huggingface.co/datasets/flreey/sfxmint-cc0-sound-effects

| Local path | Original HF path | Size (bytes) | Licence | Attribution required | Notes |
|---|---|---:|---|---|---|
| `public/assets/audio/water-bubble-36.mp3` | `sample/water-bubble-36.mp3` | 97009 | cc0-1.0 | none (CC0) |  |
| `public/assets/audio/water-plop-01.mp3` | `sample/water-plop-01.mp3` | 11745 | cc0-1.0 | none (CC0) |  |
| `public/assets/audio/water-swirl-36.mp3` | `sample/water-swirl-36.mp3` | 97009 | cc0-1.0 | none (CC0) |  |

## leodriesch/open-hdri-1k

Repo: https://huggingface.co/datasets/leodriesch/open-hdri-1k

| Local path | Original HF path | Size (bytes) | Licence | Attribution required | Notes |
|---|---|---:|---|---|---|
| `public/assets/env/aristea_wreck_1k.exr` | `data/polyhaven/aristea_wreck/aristea_wreck_1k.exr` | 1549880 | cc0-1.0 | none (CC0) | 1k EXR HDRI |

## codepawl/world-fish-glb

Repo: https://huggingface.co/datasets/codepawl/world-fish-glb

Fish GLB tier on disk: `objects/` — WebP textures, requiring only GLTFLoader + MeshoptDecoder in three.js (extensionsRequired verified from the GLB headers: `EXT_meshopt_compression`, `EXT_texture_webp`, `KHR_mesh_quantization`; no KTX2/`KHR_texture_basisu`). These files were swapped in from the initially-downloaded `mobile/` tier (12 species: mobile 1,097,236 bytes vs objects 1,802,148 bytes) to avoid self-hosting a KTX2 transcoder; the rows below list the `objects/` paths and sizes actually on disk.

Catalog names/scientific names for the 12 chosen fish are matched against `src/data/creatures.json` (`name`/`scientific`/`zone`) and recorded in the Notes column.

| Local path | Original HF path | Size (bytes) | Licence | Attribution required | Notes |
|---|---|---:|---|---|---|
| `public/assets/fish-glb/carcharodon_carcharias.glb` | `objects/carcharodon_carcharias/carcharodon_carcharias.glb` | 114812 | cc0-1.0 | none (CC0) | Catalog creature: Great White Shark — Carcharodon carcharias (open) |
| `public/assets/fish-glb/paracanthurus_hepatus.glb` | `objects/paracanthurus_hepatus/paracanthurus_hepatus.glb` | 172468 | cc0-1.0 | none (CC0) | Catalog creature: Blue Tang — Paracanthurus hepatus (reef) |
| `public/assets/fish-glb/hippocampus_kuda.glb` | `objects/hippocampus_kuda/hippocampus_kuda.glb` | 140960 | cc0-1.0 | none (CC0) | Catalog creature: Seahorse — Hippocampus kuda (reef) |
| `public/assets/fish-glb/pterois_volitans.glb` | `objects/pterois_volitans/pterois_volitans.glb` | 176148 | cc0-1.0 | none (CC0) | Catalog creature: Lionfish — Pterois volitans (reef) |
| `public/assets/fish-glb/mola_mola.glb` | `objects/mola_mola/mola_mola.glb` | 156448 | cc0-1.0 | none (CC0) | Catalog creature: Ocean Sunfish — Mola mola (open) |
| `public/assets/fish-glb/thunnus_albacares.glb` | `objects/thunnus_albacares/thunnus_albacares.glb` | 144948 | cc0-1.0 | none (CC0) | Catalog creature: Yellowfin Tuna — Thunnus albacares (open) |
| `public/assets/fish-glb/mobula_birostris.glb` | `objects/mobula_birostris/mobula_birostris.glb` | 86788 | cc0-1.0 | none (CC0) | Catalog creature: Manta Ray — Mobula birostris (reef) |
| `public/assets/fish-glb/psychrolutes_marcidus.glb` | `objects/psychrolutes_marcidus/psychrolutes_marcidus.glb` | 134284 | cc0-1.0 | none (CC0) | Catalog creature: Blobfish — Psychrolutes marcidus (deep) |
| `public/assets/fish-glb/macropinna_microstoma.glb` | `objects/macropinna_microstoma/macropinna_microstoma.glb` | 136792 | cc0-1.0 | none (CC0) | Catalog creature: Barreleye — Macropinna microstoma (deep) |
| `public/assets/fish-glb/boreogadus_saida.glb` | `objects/boreogadus_saida/boreogadus_saida.glb` | 183140 | cc0-1.0 | none (CC0) | Catalog creature: Arctic Cod — Boreogadus saida (polar) |
| `public/assets/fish-glb/chaenocephalus_aceratus.glb` | `objects/chaenocephalus_aceratus/chaenocephalus_aceratus.glb` | 189048 | cc0-1.0 | none (CC0) | Catalog creature: Ice Fish — Chaenocephalus aceratus (polar) |
| `public/assets/fish-glb/rhincodon_typus.glb` | `objects/rhincodon_typus/rhincodon_typus.glb` | 166312 | cc0-1.0 | none (CC0) | Catalog creature: Whale Shark — Rhincodon typus (open) |
| `public/assets/fish-thumbs/abyssobrotula_galatheae.webp` | `thumbs/abyssobrotula_galatheae.webp` | 3364 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/alepisaurus_ferox.webp` | `thumbs/alepisaurus_ferox.webp` | 4658 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/amia_calva.webp` | `thumbs/amia_calva.webp` | 7974 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/anabas_testudineus.webp` | `thumbs/anabas_testudineus.webp` | 10270 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/anarhichas_lupus.webp` | `thumbs/anarhichas_lupus.webp` | 8718 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/anoplogaster_cornuta.webp` | `thumbs/anoplogaster_cornuta.webp` | 11072 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/argyropelecus_aculeatus.webp` | `thumbs/argyropelecus_aculeatus.webp` | 8814 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/arothron_hispidus.webp` | `thumbs/arothron_hispidus.webp` | 5942 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/balistoides_conspicillum.webp` | `thumbs/balistoides_conspicillum.webp` | 8828 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/bathypterois_grallator.webp` | `thumbs/bathypterois_grallator.webp` | 3754 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/beryx_decadactylus.webp` | `thumbs/beryx_decadactylus.webp` | 6762 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/betta_splendens.webp` | `thumbs/betta_splendens.webp` | 10922 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/boreogadus_saida.webp` | `thumbs/boreogadus_saida.webp` | 5222 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/caranx_ignobilis.webp` | `thumbs/caranx_ignobilis.webp` | 4550 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/carassius_auratus.webp` | `thumbs/carassius_auratus.webp` | 6666 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/carcharodon_carcharias.webp` | `thumbs/carcharodon_carcharias.webp` | 3074 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/chaenocephalus_aceratus.webp` | `thumbs/chaenocephalus_aceratus.webp` | 5156 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/chaetodon_auriga.webp` | `thumbs/chaetodon_auriga.webp` | 6108 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/channa_argus.webp` | `thumbs/channa_argus.webp` | 7018 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/chauliodus_sloani.webp` | `thumbs/chauliodus_sloani.webp` | 4804 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/cheilinus_undulatus.webp` | `thumbs/cheilinus_undulatus.webp` | 7278 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/chimaera_monstrosa.webp` | `thumbs/chimaera_monstrosa.webp` | 5664 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/chlamydoselachus_anguineus.webp` | `thumbs/chlamydoselachus_anguineus.webp` | 5144 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/clupea_harengus.webp` | `thumbs/clupea_harengus.webp` | 4770 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/coryphaena_hippurus.webp` | `thumbs/coryphaena_hippurus.webp` | 6904 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/coryphaenoides_armatus.webp` | `thumbs/coryphaenoides_armatus.webp` | 4434 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/cyprinus_carpio.webp` | `thumbs/cyprinus_carpio.webp` | 6718 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/danio_rerio.webp` | `thumbs/danio_rerio.webp` | 6280 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/dicentrarchus_labrax.webp` | `thumbs/dicentrarchus_labrax.webp` | 4684 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/diodon_holocanthus.webp` | `thumbs/diodon_holocanthus.webp` | 8162 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/dissostichus_eleginoides.webp` | `thumbs/dissostichus_eleginoides.webp` | 7810 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/epinephelus_lanceolatus.webp` | `thumbs/epinephelus_lanceolatus.webp` | 11146 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/esox_lucius.webp` | `thumbs/esox_lucius.webp` | 7002 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/exocoetus_volitans.webp` | `thumbs/exocoetus_volitans.webp` | 5716 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/gadus_morhua.webp` | `thumbs/gadus_morhua.webp` | 5220 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/galeocerdo_cuvier.webp` | `thumbs/galeocerdo_cuvier.webp` | 3164 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/gnathonemus_petersii.webp` | `thumbs/gnathonemus_petersii.webp` | 6684 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/heterodontus_portusjacksoni.webp` | `thumbs/heterodontus_portusjacksoni.webp` | 4172 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/himantolophus_groenlandicus.webp` | `thumbs/himantolophus_groenlandicus.webp` | 6816 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/hippocampus_kuda.webp` | `thumbs/hippocampus_kuda.webp` | 4662 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/hippoglossus_hippoglossus.webp` | `thumbs/hippoglossus_hippoglossus.webp` | 6336 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/hoplostethus_atlanticus.webp` | `thumbs/hoplostethus_atlanticus.webp` | 8504 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/hucho_hucho.webp` | `thumbs/hucho_hucho.webp` | 4430 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/huso_huso.webp` | `thumbs/huso_huso.webp` | 3072 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/ipnops_murrayi.webp` | `thumbs/ipnops_murrayi.webp` | 3252 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/istiophorus_platypterus.webp` | `thumbs/istiophorus_platypterus.webp` | 5430 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/katsuwonus_pelamis.webp` | `thumbs/katsuwonus_pelamis.webp` | 5124 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/lampris_guttatus.webp` | `thumbs/lampris_guttatus.webp` | 12544 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/lates_niloticus.webp` | `thumbs/lates_niloticus.webp` | 5476 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/latimeria_chalumnae.webp` | `thumbs/latimeria_chalumnae.webp` | 7310 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/lepisosteus_osseus.webp` | `thumbs/lepisosteus_osseus.webp` | 4142 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/lepomis_macrochirus.webp` | `thumbs/lepomis_macrochirus.webp` | 8186 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/lophius_piscatorius.webp` | `thumbs/lophius_piscatorius.webp` | 10054 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/lutjanus_kasmira.webp` | `thumbs/lutjanus_kasmira.webp` | 7306 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/maccullochella_peelii.webp` | `thumbs/maccullochella_peelii.webp` | 7940 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/macropinna_microstoma.webp` | `thumbs/macropinna_microstoma.webp` | 4956 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/makaira_nigricans.webp` | `thumbs/makaira_nigricans.webp` | 3948 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/malacosteus_niger.webp` | `thumbs/malacosteus_niger.webp` | 6818 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/maylandia_zebra.webp` | `thumbs/maylandia_zebra.webp` | 8470 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/melanotaenia_boesemani.webp` | `thumbs/melanotaenia_boesemani.webp` | 8076 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/micropterus_salmoides.webp` | `thumbs/micropterus_salmoides.webp` | 7592 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/mitsukurina_owstoni.webp` | `thumbs/mitsukurina_owstoni.webp` | 2694 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/mobula_birostris.webp` | `thumbs/mobula_birostris.webp` | 4140 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/mola_mola.webp` | `thumbs/mola_mola.webp` | 5412 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/mustelus_mustelus.webp` | `thumbs/mustelus_mustelus.webp` | 2362 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/myctophum_punctatum.webp` | `thumbs/myctophum_punctatum.webp` | 6262 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/neoceratodus_forsteri.webp` | `thumbs/neoceratodus_forsteri.webp` | 5966 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/odonus_niger.webp` | `thumbs/odonus_niger.webp` | 5678 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/oncorhynchus_mykiss.webp` | `thumbs/oncorhynchus_mykiss.webp` | 6844 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/oncorhynchus_nerka.webp` | `thumbs/oncorhynchus_nerka.webp` | 4764 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/opisthoproctus_soleatus.webp` | `thumbs/opisthoproctus_soleatus.webp` | 9326 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/oreochromis_niloticus.webp` | `thumbs/oreochromis_niloticus.webp` | 8892 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/osphronemus_goramy.webp` | `thumbs/osphronemus_goramy.webp` | 9368 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/ostracion_cubicum.webp` | `thumbs/ostracion_cubicum.webp` | 5482 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pagothenia_borchgrevinki.webp` | `thumbs/pagothenia_borchgrevinki.webp` | 6560 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pagrus_major.webp` | `thumbs/pagrus_major.webp` | 6938 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pangasianodon_gigas.webp` | `thumbs/pangasianodon_gigas.webp` | 3716 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/paracanthurus_hepatus.webp` | `thumbs/paracanthurus_hepatus.webp` | 7030 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/paracheirodon_innesi.webp` | `thumbs/paracheirodon_innesi.webp` | 7918 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/perca_fluviatilis.webp` | `thumbs/perca_fluviatilis.webp` | 7594 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/platax_teira.webp` | `thumbs/platax_teira.webp` | 5108 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/poecilia_reticulata.webp` | `thumbs/poecilia_reticulata.webp` | 7856 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/polyodon_spathula.webp` | `thumbs/polyodon_spathula.webp` | 2788 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/polypterus_senegalus.webp` | `thumbs/polypterus_senegalus.webp` | 5180 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pomacanthus_imperator.webp` | `thumbs/pomacanthus_imperator.webp` | 11114 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/prionace_glauca.webp` | `thumbs/prionace_glauca.webp` | 3730 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/protopterus_annectens.webp` | `thumbs/protopterus_annectens.webp` | 4622 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/psychrolutes_marcidus.webp` | `thumbs/psychrolutes_marcidus.webp` | 3820 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pterois_volitans.webp` | `thumbs/pterois_volitans.webp` | 12058 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pterophyllum_scalare.webp` | `thumbs/pterophyllum_scalare.webp` | 5700 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pygocentrus_nattereri.webp` | `thumbs/pygocentrus_nattereri.webp` | 9132 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/pygoplites_diacanthus.webp` | `thumbs/pygoplites_diacanthus.webp` | 12002 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/rachycentron_canadum.webp` | `thumbs/rachycentron_canadum.webp` | 4564 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/raja_clavata.webp` | `thumbs/raja_clavata.webp` | 6690 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/regalecus_glesne.webp` | `thumbs/regalecus_glesne.webp` | 3786 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/rhincodon_typus.webp` | `thumbs/rhincodon_typus.webp` | 8460 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/rutilus_rutilus.webp` | `thumbs/rutilus_rutilus.webp` | 7850 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/salmo_salar.webp` | `thumbs/salmo_salar.webp` | 4992 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/salmo_trutta.webp` | `thumbs/salmo_trutta.webp` | 7388 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/salvelinus_alpinus.webp` | `thumbs/salvelinus_alpinus.webp` | 5474 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/sardina_pilchardus.webp` | `thumbs/sardina_pilchardus.webp` | 4714 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/scleropages_formosus.webp` | `thumbs/scleropages_formosus.webp` | 6930 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/scomber_scombrus.webp` | `thumbs/scomber_scombrus.webp` | 4640 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/scophthalmus_maximus.webp` | `thumbs/scophthalmus_maximus.webp` | 8134 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/sebastes_norvegicus.webp` | `thumbs/sebastes_norvegicus.webp` | 6892 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/silurus_glanis.webp` | `thumbs/silurus_glanis.webp` | 7714 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/somniosus_microcephalus.webp` | `thumbs/somniosus_microcephalus.webp` | 6308 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/sparus_aurata.webp` | `thumbs/sparus_aurata.webp` | 5700 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/sphyraena_barracuda.webp` | `thumbs/sphyraena_barracuda.webp` | 3422 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/sphyrna_mokarran.webp` | `thumbs/sphyrna_mokarran.webp` | 3226 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/stomias_boa.webp` | `thumbs/stomias_boa.webp` | 3820 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/symphysodon_aequifasciatus.webp` | `thumbs/symphysodon_aequifasciatus.webp` | 11780 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/synchiropus_splendidus.webp` | `thumbs/synchiropus_splendidus.webp` | 11898 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/takifugu_rubripes.webp` | `thumbs/takifugu_rubripes.webp` | 7592 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/thunnus_albacares.webp` | `thumbs/thunnus_albacares.webp` | 4842 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/thymallus_thymallus.webp` | `thumbs/thymallus_thymallus.webp` | 6622 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/torpedo_marmorata.webp` | `thumbs/torpedo_marmorata.webp` | 7904 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/toxotes_jaculatrix.webp` | `thumbs/toxotes_jaculatrix.webp` | 8148 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/xiphias_gladius.webp` | `thumbs/xiphias_gladius.webp` | 3016 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/zanclus_cornutus.webp` | `thumbs/zanclus_cornutus.webp` | 4450 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |
| `public/assets/fish-thumbs/zebrasoma_flavescens.webp` | `thumbs/zebrasoma_flavescens.webp` | 3510 | cc0-1.0 | none (CC0) | Fish portrait thumbnail |

Requested species not present in the HF repo's 121-species listing (checked via `https://huggingface.co/api/datasets/codepawl/world-fish-glb?blobs=true`), so not substituted:

- Clownfish (`Amphiprion ocellaris`): no `amphiprion_ocellaris` slug in the repo.
- Bluefin Tuna (`Thunnus thynnus`, catalog creature): no `thunnus_thynnus` slug; the repo instead has `thunnus_albacares` (Yellowfin Tuna), which was used.
- Penguin (e.g. Emperor Penguin `Aptenodytes forsteri`): no penguin slug in the repo.
- Sea turtle (e.g. Green Sea Turtle `Chelonia mydas`): no turtle slug in the repo.

## codepawl/kenney-glb

Repo: https://huggingface.co/datasets/codepawl/kenney-glb

Chosen from the API listing under `objects/` (nature-kit rocks/stone/plants only; pirate-kit skipped). Local filenames keep the original HF base name.

| Local path | Original HF path | Size (bytes) | Licence | Attribution required | Notes |
|---|---|---:|---|---|---|
| `public/assets/props/kenney/nature-kit__ground_riverRocks.glb` | `objects/nature-kit__ground_riverRocks/nature-kit__ground_riverRocks.glb` | 7000 | cc0-1.0 | none (CC0) | Kenney nature-kit prop |
| `public/assets/props/kenney/nature-kit__cliff_rock.glb` | `objects/nature-kit__cliff_rock/nature-kit__cliff_rock.glb` | 2252 | cc0-1.0 | none (CC0) | Kenney nature-kit prop |
| `public/assets/props/kenney/nature-kit__cliff_large_rock.glb` | `objects/nature-kit__cliff_large_rock/nature-kit__cliff_large_rock.glb` | 2204 | cc0-1.0 | none (CC0) | Kenney nature-kit prop |
| `public/assets/props/kenney/nature-kit__rock_largeA.glb` | `objects/nature-kit__rock_largeA/nature-kit__rock_largeA.glb` | 4032 | cc0-1.0 | none (CC0) | Kenney nature-kit prop |
| `public/assets/props/kenney/nature-kit__plant_bush.glb` | `objects/nature-kit__plant_bush/nature-kit__plant_bush.glb` | 2480 | cc0-1.0 | none (CC0) | Kenney nature-kit prop |
| `public/assets/props/kenney/nature-kit__plant_bushLarge.glb` | `objects/nature-kit__plant_bushLarge/nature-kit__plant_bushLarge.glb` | 2928 | cc0-1.0 | none (CC0) | Kenney nature-kit prop |

## codepawl/quaternius-glb (animated fish, added 2026-12-08)

Repo: https://huggingface.co/datasets/codepawl/quaternius-glb

Animated Quaternius fish (animatedfish__* packs) with a `Swim` animation clip each; used for the animated ambient fish in `src/game/world.ts` (AnimationMixer). Verified by header inspection: `EXT_meshopt_compression` + `KHR_mesh_quantization` (same loader path as world-fish-glb), one `Swim` animation per file. Local filenames keep the original HF base name.

| Local path | Original HF path | Size (bytes) | Licence | Attribution required | Notes |
|---|---|---:|---|---|---|
| `public/assets/fish-glb-anim/animatedfish__Shark.glb` | `objects/animatedfish__Shark/animatedfish__Shark.glb` | 25768 | cc0-1.0 | none (CC0) | Animated shark, `Swim` clip |
| `public/assets/fish-glb-anim/animatedfish__Manta-ray.glb` | `objects/animatedfish__Manta-ray/animatedfish__Manta-ray.glb` | 35432 | cc0-1.0 | none (CC0) | Animated manta ray, `Swim` clip |
| `public/assets/fish-glb-anim/animatedfish__Dolphin.glb` | `objects/animatedfish__Dolphin/animatedfish__Dolphin.glb` | 27016 | cc0-1.0 | none (CC0) | Animated dolphin, `Swim` clip |
| `public/assets/fish-glb-anim/animatedfish__Fish1.glb` | `objects/animatedfish__Fish1/animatedfish__Fish1.glb` | 25616 | cc0-1.0 | none (CC0) | Animated fish, `Swim` clip |
