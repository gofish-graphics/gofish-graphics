# How-to-read legends in published infographics: corpus and taxonomy

Research for the GoFish extensible-legends proposal. Date: 2026-12-16.

**Method and confidence.** Entries marked **(seen)** were checked by downloading the published image and looking at the legend itself. Entries marked **(page)** were checked against the project's web page text only. Entries marked **(from memory)** were not checked against a fetched source in this session; treat their details as likely but unverified. Several designers' own portfolio pages (Visual Cinnamon, Behance) describe the encoding in prose but do not show the legend in text form, so the images were the only reliable way to verify anatomy.

Saved images are in `ref-img/` next to this file (credits in section 6).

---

## 1. Corpus

Each entry gives: author, title, year, page URL, image URL when known, and the legend's anatomy.

### Nadieh Bremer (Visual Cinnamon, Data Sketches)

**1. Nadieh Bremer, "Satellites in Space" ("Space Wars"), Scientific American, Nov 2020.** (seen)
Page: https://www.visualcinnamon.com/portfolio/space-wars/ . Image: https://www.visualcinnamon.com/img/portfolio/2020/space-wars/space_wars_spread_rgb.png (saved as `bremer-space-wars-sciam.png`).

- A **top strip** labeled "HOW TO READ THE CHART" with a dotted rule, spanning most of the spread's width, left of it the title and deck.
- First cell is a **structure sentence**: "Each of the 2,956 dots below represents an active satellite... organized by controlling region (_columns_) and orbital type (_rows_)." The grid's two axes are explained in words, not drawn.
- Then **channel decomposition**, one mini-legend per channel, each headed by a sentence naming the channel: "Dot size represents mass of satellite" (3-step **size ladder**: 100 / 1,000 / 5,000 kg), "Dot color indicates category" (5 **swatches**), "Symbol indicates class" (4 symbols drawn inside a neutral dot, so the symbol is shown on the same base glyph as in the chart), "Shade indicates launch date" (3 dots from dark to light with a **down arrow** between Nov. 15, 1974 and Aug. 31, 2020: a ramp drawn as discrete samples plus arrow).
- A text block "Class and Category" explains the hierarchy between two of the channels (category is nested in class).
- **In-situ annotation**: five real satellites (X-37B OTV-6, USA 245, Hubble, Cosmos 2542/2543) are ringed and connected by **elbow leader lines** to labels along the bottom edge. One more callout explains highly elliptical orbits by pointing at an example dot. Row labels sit on the left with bracket ticks.

**2. Nadieh Bremer, "Olympic Feathers" (All Olympic Gold Medal Winners), 2016 (print poster version).** (seen)
Page: https://www.visualcinnamon.com/portfolio/olympic-feathers/ . Image: https://www.visualcinnamon.com/img/portfolio/2016/olympic-feathers/olympic_feathers_print.jpeg (saved as `bremer-olympic-feathers.jpg`).

- A block headed "HOW TO READ THE VISUAL", lower left, beside the intro text.
- **Extracted exemplar**: one slice ("feather") cut out of a circle and drawn alone at legend size, with a "Discipline" label at its tip, ♀ and ♂ icons on its left and right halves, and "1896" and "2016" at its two ends joined by a **dashed dimension line** along the radial axis. It looks like real data (a real discipline's medals) but is not named.
- Prose beside it, one paragraph per idea: circle = group of sports; slice = discipline; radial = edition 1896 to 2016; background half color = gender; small curved rectangles = medals; the example slice shows medal width per edition; ordering within a band.
- **Color key as a thematic glyph**: continent colors are shown as the Olympic rings, each ring labeled with its continent in the ring's color. This is a swatch row in which the swatches form a recognizable symbol.
- Story callouts around the circles: colored headline + paragraph + a long vertical **leader line** ending in a small circle on the exact medal.

**3. Nadieh Bremer, "Top 2000 loves the 70s & 80s", Data Sketches, Dec 2016.** (seen)
Page: https://www.visualcinnamon.com/portfolio/top2000/ . Image: https://www.visualcinnamon.com/img/portfolio/2016/top-2000/top_2000_poster_detail_1.jpg (saved as `bremer-top2000-70s-80s.jpg`).

- Intro paragraph contains an **inline glyph in the sentence**: "Each ● to the right represents a song in the Top 2000. It is placed according to its year of release. In the legend below you can see what the size and color of a song means."
- **Size ladder**, "Position in Top 2000": 9 circles at 1, 10, 25, 50, 100, 250, 500, 1000, 2000. The largest (rank 1) is drawn as a vinyl record, which also teaches that the top 10 are records. The ladder runs large to small, left to right, with non-uniform value steps.
- **Gray ladder**, "Highest position reached in weekly Top 40": 6 dots dark to light, labeled 1 and 40 at the ends, plus one separate pale dot labeled "never reached the top 40" (an out-of-scale category appended to a ramp).
- Highlight colors (Beatles blue, Bowie yellow, Prince purple) are **not in the legend**; they are taught by story callouts whose vertical accent bar is in that color.
- Numbered badges 1 to 10 next to song names, with thin curved leader lines into the cloud. A diagonal "Year of release" **arrow axis** plus decade labels placed inside the cloud.

**4. Nadieh Bremer & Zan Armstrong, "Why Are So Many Babies Born around 8:00 A.M.?", Scientific American, 2017.** (from memory)
Page: https://www.informationisbeautifulawards.com/showcase/2100 . Radial 24-hour clock charts per day type; legend is a small **mini-chart** showing one clock with "midnight / noon" marks and a curved arrow for direction of time, and a color key for day types.

**5. Nadieh Bremer, "Why do Cats and Dogs...?", Google News Lab, 2019.** (page)
Page: https://www.visualcinnamon.com/portfolio/why-do-cats-and-dogs/ . Interactive; teaching is done by **scrollytelling and highlighting**: selecting a highlighted word in the text reveals the matching circles below. Legend role is played by the text.

**6. Nadieh Bremer, "Intangible Cultural Heritage" (UNESCO), 2018.** (page)
Page: https://www.visualcinnamon.com/portfolio/intangible-cultural-heritage/ . Network constellation; legend is mainly **interactive focus** (hovering an element reveals its connections). Static image (`intangible_cultural_heritage_detail_3.png`) shows half-and-half colored dots (two-category membership encoded as split fill) with no visible key. Not saved.

**7. Nadieh Bremer, "Royal Constellations", Data Sketches, 2016.** (page)
Page: https://www.visualcinnamon.com/portfolio/royal-constellations/ . No formal legend; reading is taught by interaction (hover shows 6 degrees of separation, click two people shows shortest path). Included as a counter-example: legend replaced by interactive structure reveal.

### Federica Fragapane

**8. Federica Fragapane, "Space Junk", BBC Science Focus, 2019.** (seen)
Page: https://www.informationisbeautifulawards.com/showcase/4268-space-junk ; Behance https://behance.net/gallery/81688575/Space-Junk-BBC-Science-Focus . Image: https://iibawards-prod.s3.amazonaws.com/projects/images/000/004/268/large.jpg (saved, resized, as `fragapane-space-junk.jpg`).

- **Top strip** of four cells separated by thin vertical rules.
- Cell 1 is a **schematic miniature glyph**: a tiny fan of stems with dots, labeled "OBJECTS", with two **dashed brackets**: one around the group, "Objects divided by their distance from Earth"; one along a stem, "Lines length = average distance from Earth". Structure and one channel are read off the same small glyph.
- Cell 2: "Color = type of object" with 3 circle **swatches**.
- Cell 3: "Area of the circle = number of objects orbiting Earth at the indicated distance", with **one reference circle** labeled 600, joined to the word "number" by a **dashed leader**. A single-sample size legend.
- Cell 4: "Lines thickness = mass in tonnes..." followed by a **7-step ladder** of lens-shaped stems (0 dotted, <10, 11-50, ... >1,000): binned values, drawn in the mark's own shape.
- The phrase pattern is "channel = field", with the field word underlined.
- The y scale (average distance from Earth) is a **tick ruler on the left** with reference objects (GOES satellite, GPS satellites, ISS, Hubble) placed as diamonds on it: the axis doubles as an annotation of real-world anchors.

**9. Federica Fragapane & Alex Piacentini, "The Stories Behind a Line", 2017.** (seen)
Page: https://www.informationisbeautifulawards.com/showcase/2497 (project site storiesbehindaline.com currently serves a wrong TLS certificate). Image: https://iibawards-prod.s3.amazonaws.com/projects/images/000/002/497/large.jpg (saved as `fragapane-stories-behind-a-line.jpg`).

- Lower-left **corner block**, repeated on every view (per-view legend that changes with the view).
- "Days": two line swatches (light = days of travel to reach the city, dark = days of stay).
- "Transportation": 6 **line-style swatches** (dotted = on foot, dashed variants = car/bus/truck, train, boat, solid = no data).
- In the "Data" view the block becomes **"Days and kilometers"**: a **mini-chart** with one schematic rectangle, an arrow along its bottom "days of travel →", an arrow down its side "km ↓", and a line above it with the number "2" and "days of stay in the city". It is a miniature of one row of the chart, with dimension arrows naming what each extent means.

**10. Federica Fragapane, "The Shape of Dreams", Google News Lab, 2018.** (from memory)
Page: https://www.theshapeofdreams.com/ . Each dream topic is a shape; legend is an annotated exemplar shape where the number of "lines" and their length map to search volume across countries, explained with leader lines on one enlarged glyph.

**11. Federica Fragapane, "Carbon dioxide emissions" / La Lettura Visual Data series (e.g. Dylan lyrics, Pulitzer Prizes), 2016-2017.** (from memory for anatomy; quote source: page)
Interview: https://www.storybench.org/italian-information-designer-visualized-bob-dylan-lyrics-pulitzer-prizes/ . La Lettura pieces typically carry a top-left "Come leggere" block: an enlarged exemplar glyph with 3 to 5 leader-line callouts, plus a swatch row.

### Giorgia Lupi / Accurat

**12. Giorgia Lupi, Simone Quadri, Gabriele Rossi, Davide Ciuffi, Federica Fragapane, Francesco Majno (Accurat), "Nobels, no degrees", La Lettura, 2012.** (seen)
Page: https://informationisbeautifulawards.com/showcase/204-nobels-no-degrees . Image: https://iibawards-prod.s3.amazonaws.com/projects/images/000/000/204/large.jpg (saved, resized, as `lupi-accurat-nobels-no-degrees.jpg`).

- Top-left "How to read it" text block (structure: "Each dot represents a Nobel laureate... positioned according to the year... (x axis) and age... (y axis)").
- To its right, the **legend is an extra band drawn in the chart's own rotated coordinate system**, the same angle and grid as the real category bands. It is a synthetic exemplar band annotated in place: "age time trend" (solid line), "average age for each CATEGORY" and "average age of Nobel laureate" (dashed line), "Nobel awarded to more than one person" (a linked pair), "in-depth examination", a **dimension marker "10 years"** between two grid lines, man/woman dot vs ringed dot, and a **bracket** "grade level: PhD / master / bachelor / no degree" that explains the bar stack at the band's end.
- **Numbered badges** 1 to 7 on specific laureates in the chart, each keyed to a numbered story paragraph at the bottom right whose category names are **set in the category color** (inline styled text as color key).
- Category labels are direct labels at the start of each band, with average ages in parentheses.

**13. Giorgia Lupi & Stefanie Posavec, "Dear Data", 2014-2015.** (page, via interview)
Page: http://www.dear-data.com/ . Every hand-drawn postcard carries its legend **on the back**, written by hand: a list of small symbol drawings with text, often with arrows into a sample symbol showing what each stroke means. The legend is a separate side of the artifact. Lupi: "the back of the card contains the address... and the legend how to interpret our drawing" (search snippet; see section 5).

**14. Giorgia Lupi (Accurat), "Brain drain" / "Bruises: The Data We Don't See" (2018, with Kaki King).** (from memory)
Bruises: https://medium.com/@giorgialupi/bruises-the-data-we-dont-see-1fa2ea8f8de4 . Daily glyphs of petals and dots; legend is a **schematic exemplar** with each component labeled by a leader line (platelet count, bruises, fever, pain), drawn in the hand-drawn style of the piece.

### Alberto Lucas López (National Geographic)

**15. Alberto Lucas López, Ryan Williams, Kaya Berne, "Migration Waves", National Geographic, 2019.** (seen)
Page: https://www.informationisbeautifulawards.com/showcase/4191 . Image: https://iibawards-prod.s3.amazonaws.com/projects/images/000/004/191/large.png (saved, resized, as `lucaslopez-migration-waves-natgeo.jpg`).

- Left column, under the title: a **schematic exemplar** of one country's wave. A vertical axis labeled "COUNTRY" runs from 1967 (top) to 2017 (bottom). A black lobe bulges left with an arrow "Number of people ←"; a white lobe bulges right with "Number of people →". Beside each, a large headline "WHEN EMIGRATION IS HIGHER" / "WHEN IMMIGRATION IS HIGHER" and a sentence "Black indicates more people leaving...". Synthetic, not a real country.
- Separate **scale ruler** at the far bottom right: "0 1 2 3 4 Millions of people", placed under the last column (United States).
- Symbol key at bottom left: ★ ····· ☼ "Nation in conflict ... Destination", with "Larger refugee crises shown above": a **two-symbol relation key** (a connector between two marks), matched by dotted lines drawn across columns in the chart.
- In-chart **value callouts**: "-3.6 million", "-4.2 M", "8.6 million people" with arrows at the peak of selected lobes. Group brackets below columns: "Top 10 net-emigration countries", etc. Header arrow "HIGHER EMIGRATION ←→ HIGHER IMMIGRATION" across the whole chart (a directional axis label).

**16. Alberto Lucas López, "Plastic Profusion" and other NatGeo graphics, 2018-2019.** (from memory) https://www.informationisbeautifulawards.com/showcase/4192 . NatGeo house style: a top or side "how to read" exemplar with arrows and short labels.

### Moritz Stefaner

**17. Moritz Stefaner with Raureif, "OECD Better Life Index", 2011 onward.** (seen + page)
Page: https://truth-and-beauty.net/projects/oecd-better-life-index . Image: https://truth-and-beauty.net/_app/immutable/assets/01.BBCLdMet.jpeg (saved as `stefaner-oecd-better-life-flower.jpg`).

- **Schematic exemplar with all parts at equal value**: one flower with 11 petals of the same length, each petal's topic shown by an icon in a colored circle plus the topic name, both in the petal's color, set radially outside the petal tip. Equal petals isolate the structure (which petal is which) from the value channel.
- Prose: "Each country is represented by one flower, one topic by one of its petals. The length of a petal indicates the score..."; "The higher the score, the higher the flower will rise." Petal width and saturation encode user weighting (interactive).

**18. Moritz Stefaner, "Multiplicity", 2018; "Peak Spotting", 2017.** (from memory) Multiplicity is a photo mosaic; legend is mostly cluster labels placed in situ. Included only as a direct-labeling example.

### Valentina D'Efilippo

**19. Valentina D'Efilippo & Nicolas Pigelet, "Poppy Field", 2014.** (seen)
Page: https://www.poppyfield.org/ . Image: https://www.poppyfield.org/img/explanation.png (saved as `defilippo-poppy-field-explanation.png`).

- A **schematic exemplar with dimension lines**: one stem rising as a curve from "Start" to "End" along a horizontal double-arrow labeled "TIMELINE"; a dotted vertical **bracket** labeled "DURATION" on the right; the flower at the top labeled "SIZE / No. of deaths". Color (areas involved) is explained in prose.
- The stem's height encodes duration, so the legend's dimension lines are drawn on the glyph's own geometry, not on a separate axis.

**20. Valentina D'Efilippo & Miriam Quick, "OddityViz", 2016.** (page) https://www.informationisbeautifulawards.com/showcase/2123 . Engraved records, each visualizing one aspect of the song; the explanation lives in an accompanying booklet/poster (legend as separate artifact). Not saved (photo did not show the key).

### Shirley Wu

**21. Shirley Wu, "Film Flowers", 2017.** (from memory) https://sxywu.github.io/filmflowers . Each film is a flower; a top legend shows one **schematic flower** with petal shape = parental rating, petal size = IMDb rating, petal count = ... and color = genre, plus small swatches. Treat channel assignments as unverified.

**22. Shirley Wu, "An Interactive Visualization of Every Line in Hamilton", The Pudding, 2017.** (from memory) https://pudding.cool/2017/03/hamilton/ . Each line of the musical is a small rounded rect colored by character. Teaching is a **build-up sequence** in scrollytelling: one character, then pairs, then themes, with the filter panel itself acting as a legend of character avatars.

**23. Shirley Wu, "Legends" (women Nobel laureates as crystals), Data Sketches, Dec 2018.** (page) https://www.datasketch.es/project/legends . Size = Wikipedia backlinks, facets = sources, color = prize category, depth = year. Legend shows an exemplar crystal per channel (from memory).

### Other designers and outlets

**24. W. E. B. Du Bois and team, "Occupations of Negroes and Whites in Georgia", plate 27 of _The Georgia Negro_, Paris Exposition 1900.** (seen)
Page: https://www.loc.gov/pictures/collection/anedub/item/2005676812/ . Image via Wikimedia Commons (public domain), saved as `dubois-occupations-georgia.jpg`.

- Five large painted **circle swatches** with hand-lettered category names, split two on the left and three on the right, set in the **negative space of the bow-tie** formed by the two half-pies. Swatch shape (circle) differs from the mark shape (wedge). Percentages are direct labels inside wedges; group labels ("NEGROES.", "WHITES.") at the arcs.

**25. Sonja Kuijpers (Studio Terp), "A View on Despair", 2019.** (page)
Page: https://www.studioterp.nl/a-view-on-despair-a-datavisualization-project-by-studio-terp/ . Legend image: https://www.studioterp.nl/wp-content/uploads/2019/06/STUDIO-TERP_A-view-on-despair_legend.svg (not saved; SVG).

- A **pictogram key**: seven landscape elements, each one = one method (tree = hanging, cloud = drugs/alcohol/medicines, light = train/metro, wave = drowning, building = jumping, grass = other, star = unknown), stacked vertically with bold labels. Age group (8 bins) is encoded by "colour, form and size" of the same elements and explained separately. Men/women totals sit above the key. The legend shape vocabulary is the scene's vocabulary.

**26. Stefanie Posavec, "Writing Without Words" (On the Road), 2008.** (from memory) https://www.stefanieposavec.com/writing-without-words . Sentence-branch trees; a separate key panel shows a mini tree with each structural level labeled (chapter, paragraph, sentence, word) and theme colors as swatches. A **structure key**.

**27. Periscopic, "U.S. Gun Deaths", 2013.** (from memory) https://guns.periscopic.com/ . **Build-up sequence**: the piece opens by drawing one victim's arc, labels "age at death" and "stolen years" (gray continuation), then adds the rest. Each arc's orange part and gray part are explained on that first arc, so the first item is the legend.

**28. South China Morning Post, "The History of the Forbidden City: A Visual Explainer", 2019.** (from memory) https://www.informationisbeautifulawards.com/showcase/4119 . Explainer with an "anatomy of" illustration: **labeled exploded diagram** with numbered badges.

**29. Reuters Graphics (Simon Scarr et al.), "Drowning in Plastic", 2019.** (from memory) https://www.informationisbeautifulawards.com/showcase/4009 . **Unit-comparison legend**: a pile of bottles is calibrated by placing a familiar object (person, Eiffel Tower) beside it. Scale is taught by a real-world reference, not a ladder.

**30. Eleanor Lutz, "An Atlas of Space" and "Tabletop Whale" diagrams, 2017-2019.** (from memory) https://tabletopwhale.com/ . Scientific-illustration style: anatomy diagrams with radial callouts and leader lines; map series with a bottom key strip.

### Scientific and convention keys

**31. Station model (US National Weather Service).** (seen)
Image: https://commons.wikimedia.org/wiki/File:Station_model.gif (public domain, US government), saved as `science-station-model.gif`.

- One **real-valued exemplar glyph** (a full station plot) at the center of a frame, with ~16 **radial callouts** on all sides, each with a straight leader line to the exact sub-element (barb, numeral, symbol).
- Each callout gives the **field and the value read for this exemplar**: "Wind speed (18 to 22 knots)", "Temperature in degrees Fahrenheit" (pointing at 34), "Barometric tendency in past 3 hours (rising)". The legend teaches both the channel mapping and how to decode the exemplar.

**32. Wind barb key.** (seen)
Image: https://commons.wikimedia.org/wiki/File:Wind_barbs.gif (public domain), saved as `science-wind-barbs.gif`.

- Four **worked examples** in a column, each glyph followed by its full reading ("Wind blowing from the west at 75 knots"). The first has an **additive decomposition** above it: "50 + 10 + 10 + 5" with arrows to the pennant, two full barbs, and a half barb. A range of examples plus a decomposition of one, instead of a channel table.

**33. Box plot "how to read" key.** (from memory) Common in newspapers and textbooks (e.g. Wikipedia "Box plot" figure). A **schematic exemplar** box with **brackets** on one side for "IQR / 50% of data" and leader lines to median, whiskers, outliers; sometimes a histogram or dot strip drawn beside it to show the data the box summarizes (legend-as-distribution).

**34. Horizon chart construction (Heer, Kong, Agrawala, CHI 2009; Saito et al. 2005).** (from memory) The standard explanation is a **build-up sequence** of 3 to 4 panels: area chart, then mirrored negatives, then banded, then bands layered. Each step adds one encoding.

---

## 2. Taxonomy of legend construction patterns

Counts are over the 34 corpus entries (an entry can use several patterns). Counts in brackets are the subset verified by looking at the image (13 entries seen).

| #   | Pattern                               | Definition                                                                                                                                                                                             | Examples (entry numbers)                                                  | Count [seen] |
| --- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | ------------ |
| P1  | **Channel decomposition strip**       | One small cell per channel, each headed by "channel = field" text, laid in a row or grid (often the top strip). Each cell uses whatever form suits its channel: swatches, ladder, symbol list.         | 1, 2, 3, 8, 9, 15, 21, 24, 25, 26, 30                                     | 11 [8]       |
| P2  | **Swatch list (categorical)**         | Colored or styled samples with labels: color dots, line styles, symbols, pictograms. The sample shape may match the mark (line styles in 9) or not (circles for wedges in 24).                         | 1, 2, 3, 8, 9, 12, 15, 21, 24, 25, 26                                     | 11 [8]       |
| P3  | **Range ladder**                      | Several instances of the mark at increasing values of one channel, labeled. Includes binned ladders (8's lens widths), non-uniform steps (3's ranks), and a ramp sampled as discrete dots (1's shade). | 1, 3, 8, 32                                                               | 4 [4]        |
| P4  | **Single reference sample**           | One instance of the size channel with its value ("600"), no ladder. Reader extrapolates.                                                                                                               | 8                                                                         | 1 [1]        |
| P5  | **Schematic exemplar**                | A synthetic glyph drawn at "typical" or equal values so every part is visible; parts labeled with callouts, brackets, or dimension lines.                                                              | 8 (cell 1), 10, 14, 15, 17, 19, 21, 26, 33                                | 9 [4]        |
| P6  | **Extracted real exemplar**           | One real or realistic mark pulled out of the chart, enlarged, and annotated.                                                                                                                           | 2, 31                                                                     | 2 [2]        |
| P7  | **Exemplar with readings**            | Exemplar whose callouts give both field name and the value read for that exemplar ("Wind speed (18 to 22 knots)"), or full worked readings of several examples.                                        | 31, 32                                                                    | 2 [2]        |
| P8  | **Mini-chart legend**                 | A small copy of the chart's coordinate frame, with arrows or dimension lines naming each axis and extent.                                                                                              | 4, 9 (Data view), 12, 19                                                  | 4 [3]        |
| P9  | **Legend in the chart's own frame**   | The exemplar is placed in the chart's coordinate system (same rotation, grid, scale), as if it were one more row.                                                                                      | 12                                                                        | 1 [1]        |
| P10 | **In-situ annotation of real items**  | Real marks in the chart are ringed or pointed at, with names or stories; teaches structure and highlights.                                                                                             | 1, 2, 3, 12, 15, 27                                                       | 6 [5]        |
| P11 | **Numbered badges keyed to text**     | Small numbers on marks, matched to a numbered list elsewhere.                                                                                                                                          | 3, 12, 28                                                                 | 3 [2]        |
| P12 | **Structure sentence**                | A prose sentence stating what one mark is and what the layout axes are ("Each dot represents..."), usually in or near the legend. Sometimes with the glyph inline in the sentence.                     | 1, 2, 3, 12, 17, 25 and most others                                       | 15+ [6]      |
| P13 | **Inline styled text as key**         | Words set in the encoding color, or an inline glyph, inside running text.                                                                                                                              | 2 (ring labels), 3 (● in sentence), 12 (category names), 17 (topic names) | 4 [4]        |
| P14 | **Build-up sequence**                 | Steps that add one encoding at a time (static panels or scrollytelling).                                                                                                                               | 22, 27, 34                                                                | 3 [0]        |
| P15 | **Reference anchors on an axis**      | Known real-world objects placed on an axis or next to a mark to calibrate scale.                                                                                                                       | 8 (GOES, ISS on distance axis), 29                                        | 2 [1]        |
| P16 | **Separate scale ruler**              | A plain tick ruler for a length channel, set apart from the chart (often under the last column).                                                                                                       | 15                                                                        | 1 [1]        |
| P17 | **Relation key**                      | A legend entry made of two marks and a connector ("nation in conflict ····· destination").                                                                                                             | 15                                                                        | 1 [1]        |
| P18 | **Legend as separate artifact**       | The key is on another surface: back of a postcard, booklet, separate panel.                                                                                                                            | 13, 20                                                                    | 2 [0]        |
| P19 | **Interaction instead of legend**     | Hover/click reveals structure; no static key.                                                                                                                                                          | 5, 6, 7, 22                                                               | 4 [0]        |
| P20 | **Direct labeling instead of legend** | Categories labeled at the marks.                                                                                                                                                                       | 12 (band labels), 17, 18, 24 (percentages)                                | 4 [3]        |
| P21 | **Per-view legend**                   | The legend block is regenerated per view or per small multiple, changing its content with the view.                                                                                                    | 9                                                                         | 1 [1]        |

Patterns from the brief that the corpus did **not** support well:

- **Nested/concentric size legend**: not seen in this corpus. Designers used ladders (side by side) or one reference circle instead. It is common in cartography and in tools (d3-legend, ggplot), less so in these infographics.
- **Legend-as-distribution** (histogram on a color ramp): not seen in this corpus except as the box plot pattern (33, from memory). Datawrapper and Observable Plot use it; these designers did not.
- **Categorical key with small-multiples outline**: not found.

Observations that matter for the API:

1. **A how-to-read block is usually a composite.** Entries 1, 2, 8, 12, 15 all combine P12 (sentence) + P5/P6/P8 (exemplar or mini-chart) + P1/P2/P3 (per-channel cells) + P10 (in-situ callouts). A legend API that produces one "legend" per scale covers only the P1-P3 cells.
2. **The exemplar is drawn with the chart's own mark code.** In 2, 8, 12, 15, 19 the exemplar is the same glyph (slice, stem fan, rotated band, wave, poppy) with the chart's encoding, at a hand-picked datum, plus annotations. This argues for "render my mark at this datum, in a small frame, and let me annotate its parts by name."
3. **Ladders use the mark's own shape**, not a generic circle: lens strokes (8), vinyl record at rank 1 (3), symbol inside a base dot (1), line styles (9).
4. **Callouts point at sub-parts of a glyph** (a petal, a barb, the stem's length, the band's trend line). The annotation target is a named part inside a mark, not the mark's bounding box.
5. **Dimension lines and brackets annotate a length channel on the glyph's own geometry** (19 TIMELINE/DURATION, 9 km/days arrows, 12 "10 years", 8 dashed bracket on stem). This is a guide for an extent inside one mark.
6. **Text is part of the legend.** Every seen piece had a "channel = field" or "Each X represents Y" sentence. Several put glyphs or encoding colors inside the sentence.

---

## 3. Annotation vocabulary

| Device                               | What it is                                                       | Seen in                                                                          | What it reads                                                                    |
| ------------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Callout with straight leader line    | Short text + line to a point                                     | 31 (16 callouts), 2, 8                                                           | channel-to-field (31: "Temperature in degrees F"), plus value                    |
| Elbow leader to edge label           | Ring around a mark, orthogonal line to a label on the frame edge | 1                                                                                | identity of a real item (structure)                                              |
| Long vertical leader ending in a dot | Headline + paragraph, thin line, small circle on a datum         | 2, 3                                                                             | story about one datum                                                            |
| Dashed bracket                       | Dashed square bracket spanning a group or a length               | 8                                                                                | structure ("objects divided by distance") and channel ("line length = distance") |
| Solid bracket / brace                | Spans a stack or a set of rows                                   | 12 ("grade level"), 15 (column groups), 1 (row labels)                           | structure / grouping                                                             |
| Dimension line with arrowheads       | Double arrow with a label, along an extent                       | 19 (TIMELINE), 12 ("10 years"), 2 (1896 to 2016, dashed)                         | scale of a length channel, or which axis is time                                 |
| Axis arrow with label                | Single arrow with direction text                                 | 9 ("km ↓", "days of travel →"), 15 ("Number of people ←"), 3 ("Year of release") | channel-to-field plus direction ("larger = more")                                |
| Directional header arrow             | Wide arrow across the chart with two opposing labels             | 15 ("HIGHER EMIGRATION ←→ HIGHER IMMIGRATION")                                   | meaning of a diverging direction                                                 |
| Ramp as samples plus arrow           | Discrete dots with an arrow between endpoint labels              | 1 (launch date)                                                                  | scale ordering (older to newer)                                                  |
| Swatch row / column                  | Color or style sample + label                                    | 1, 2, 8, 9, 15, 24, 25                                                           | channel-to-field (category membership)                                           |
| Ladder                               | Sized samples + value labels                                     | 1, 3, 8                                                                          | scale ("larger = more", with values)                                             |
| Single sample with value             | One circle with a number                                         | 8 ("600")                                                                        | scale anchor                                                                     |
| Additive decomposition               | "50 + 10 + 10 + 5" with arrows to glyph parts                    | 32                                                                               | how parts compose a value (scale and structure)                                  |
| Worked reading                       | Glyph + full sentence of what it says                            | 32                                                                               | full decoding of one example                                                     |
| Numbered badge                       | Small number on a mark, keyed to numbered text                   | 3, 12                                                                            | identity, story                                                                  |
| Inline glyph in prose                | "Each ● represents..."                                           | 3                                                                                | structure (one mark = one item)                                                  |
| Inline text in encoding color        | Category name colored like its marks                             | 2, 12, 17                                                                        | channel-to-field                                                                 |
| Color accent bar on a text block     | Vertical colored bar beside a callout paragraph                  | 3                                                                                | channel-to-field for highlight colors not in the legend                          |
| Thematic swatch arrangement          | Swatches arranged as a symbol (Olympic rings)                    | 2                                                                                | channel-to-field, with theme                                                     |
| Reference object on an axis          | Known object marked at its value                                 | 8 (ISS, GOES), 29                                                                | scale calibration                                                                |
| Relation glyph                       | Two symbols joined by a dotted line                              | 15                                                                               | structure (a link type)                                                          |

Grouping by what is read:

- **Channel-to-field** ("color = type of object"): swatches, "channel = field" headers, inline colored text, single-line callouts naming a field, axis arrows with field names.
- **Scale** ("larger = more", "this size = 600"): ladders, single reference samples, dimension lines with values, ramp samples with arrow, rulers, reference objects, additive decomposition.
- **Structure** ("each petal is one topic", "columns are regions"): structure sentences, brackets around groups, schematic exemplars labeled by part, elbow leaders to named real items, relation glyphs, numbered badges.

Brackets and dimension lines sit between scale and structure: they say which extent of a glyph carries a field, and sometimes give its unit.

---

## 4. Patterns ranked by how hard they are for an API

1. **Legend in the chart's own frame** (12 Nobels): exemplar lives in the chart's rotated coordinates and grid.
2. **Exemplar with part-level callouts** (31 station model; 2 Olympic slice; 17 OECD flower): annotation targets are named sub-parts of a composite glyph.
3. **Dimension lines on a glyph's own extent** (19 Poppy Field; 9 Stories mini-chart): guides drawn on one mark's geometry, in data units.
4. **Composite how-to-read strip** (1 Space Wars; 8 Space Junk): sentence + mini glyph + per-channel cells in mark-specific forms, in one aligned strip.
5. **Ladder in the mark's own shape with special-cased ends** (3 Top 2000: rank 1 drawn as vinyl, "never reached" appended to a ramp).
6. **Schematic exemplar for a diverging/two-sided glyph** (15 Migration Waves) plus a separate ruler and relation key.
7. **Additive decomposition** (32 wind barbs).
8. **Categorical key placed in negative space of the chart** (24 Du Bois).

---

## 5. What practitioners say

Quotes below were fetched this session unless marked.

**Federica Fragapane** (interview by Aleszu Bajak, Storybench, 17 July 2017, https://www.storybench.org/italian-information-designer-visualized-bob-dylan-lyrics-pulitzer-prizes/):

- "Providing a clear key is essential in these projects."
- "In the Visual Data column there is always space for explanatory text: it is very important, but I also focus my efforts on the legend, keeping in mind that it's often one of the first elements the readers look for." (joined from two fetched fragments of the same sentence)
- "I think it's also important to test the efficiency of the annotations and the legend."
- "the most valuable advice and comments come from the people who are not data visualization experts"

**Federica Fragapane** (Storybench, 28 Feb 2022, https://www.storybench.org/federica-fragapane-on-using-minimalistic-shapes-lines-and-tree-branches-to-convey-powerful-stories/):

- "It is very important as a designer to declare my human intervention."
- "I always write a short text describing not only what is happening on the page."

**Giorgia Lupi** (interview by Jason Forrest and Alyssa Bell, Nightingale, 14 Aug 2019, https://nightingaledvs.com/the-data-we-do-not-see-an-interview-with-giorgia-lupi/):

- Interviewer: "you seem to often rely heavily on an elaborate legend."
- "So of course if you are designing for a pilot that is landing a plane, well, you don't have time to read a legend."
- "[Because I try to build a language...] a legend is really important because it's the only way for making sure that people will get access to the information."
- "This is another reason why I always provide a legend and that's something that artists sometimes don't do."
- Dear Data: the back of each card holds "the legend how to interpret our drawing" (search-result snippet, source page not opened).

**Lisa Charlotte Muth** (Datawrapper blog, "How to design a useful (and fun!) color key for your data visualization", 28 Aug 2023, https://www.datawrapper.de/blog/color-keys-for-data-visualizations):

- "Your readers won't know what a color indicates if you don't explain it to them."
- "You might be able to use direct labels instead"
- "place your colors in the same order in both key and chart"
- "consider using a grid layout — it's easier to skim and looks tidier"

**Jen Christiansen** (The Open Notebook, "Tip Sheet: Designing Science Graphics", 7 Feb 2023, https://www.theopennotebook.com/2023/02/07/tip-sheet-designing-science-graphics/):

- "A few labels can go a long way in helping with reader comprehension."
- "Annotate the primary source material directly, in plain language."
- "Are labels legible? Refine leader lines and double-check alignments."
- "Pay special attention to how labels and other text elements are interacting with the imagery."
- (from memory) Her book _Building Science Graphics_ (CRC Press, 2023) argues for direct labels over keys where space allows, and for a key when the same encoding repeats across many items. Not verified this session.

**Robert Simmon** (Scientific American blog, "Data Visualization Advice for Scientists", 19 Feb 2016, https://www.scientificamerican.com/blog/sa-visual/data-visualization-advice-for-scientists/):

- "Supporting text (tick labels, annotations, citations) are smaller, lighter in weight"

**Susie Lu** (d3-legend, https://d3-legend.susielu.com/): "Tired of making legends for your data visualizations? Me too, enjoy." The library's legend types are color, size (circles or lines), and symbol, one per scale: exactly the P1-P3 cells, nothing for exemplars. Her d3-annotation (https://d3-annotation.susielu.com/) splits an annotation into **note** and **connector** (line, elbow, curve; ends none/arrow/dot) and a subject (circle, rect, threshold, badge, bracket in later versions). That anatomy matches the callouts in section 3.

**Maarten Lambrechts**, Xenographics (https://xeno.graphics/about): the collection aims "to fight xenographphobia and popularize new chart types." Each entry pairs a novel chart with an explanation of how to read it (from memory for the per-entry structure).

**Nadieh Bremer**: no direct quote about legends was found in fetched pages. Her Space Wars, Olympic Feathers and Top 2000 pieces all carry a block titled "How to read the chart/visual", which is the strongest evidence of her practice. (from memory) In Data Sketches she writes about adding the legend late, once the design has settled.

**Amanda Cox** (from memory, Eyeo 2011, widely quoted, not verified): "The annotation layer is the most important thing we do."

---

## 6. Saved images and credits

All in `ref-img/`. Used here as cited precedent for a private review page. Third-party copyright applies except where marked public domain.

| File                                              | Source page                                                                             | Credit                                                                                                                                               |
| ------------------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bremer-space-wars-sciam.png`                     | https://www.visualcinnamon.com/portfolio/space-wars/                                    | "Satellites in Space", Nadieh Bremer for Scientific American, Nov 2020                                                                               |
| `bremer-olympic-feathers.jpg`                     | https://www.visualcinnamon.com/portfolio/olympic-feathers/                              | "All Olympic Gold Medal Winners" (Olympic Feathers), Nadieh Bremer, 2016                                                                             |
| `bremer-top2000-70s-80s.jpg`                      | https://www.visualcinnamon.com/portfolio/top2000/                                       | "Top 2000 loves the 70's & 80's", Nadieh Bremer, Data Sketches, 2016                                                                                 |
| `fragapane-space-junk.jpg` (resized to 2400 px)   | https://www.informationisbeautifulawards.com/showcase/4268-space-junk                   | "Space Junk", Federica Fragapane for BBC Science Focus, 2019 (art editor Joe Eden)                                                                   |
| `fragapane-stories-behind-a-line.jpg` (resized)   | https://www.informationisbeautifulawards.com/showcase/2497                              | "The Stories Behind a Line", Federica Fragapane and Alex Piacentini, 2017                                                                            |
| `lupi-accurat-nobels-no-degrees.jpg` (resized)    | https://informationisbeautifulawards.com/showcase/204-nobels-no-degrees                 | "Nobels, no degrees", Giorgia Lupi, Simone Quadri, Gabriele Rossi, Davide Ciuffi, Federica Fragapane, Francesco Majno (Accurat) for La Lettura, 2012 |
| `lucaslopez-migration-waves-natgeo.jpg` (resized) | https://www.informationisbeautifulawards.com/showcase/4191                              | "Migration Waves", Alberto Lucas López, Ryan Williams, Kaya Berne, National Geographic, 2019                                                         |
| `stefaner-oecd-better-life-flower.jpg` (resized)  | https://truth-and-beauty.net/projects/oecd-better-life-index                            | OECD Better Life Index, Moritz Stefaner with Raureif for the OECD, 2011                                                                              |
| `defilippo-poppy-field-explanation.png`           | https://www.poppyfield.org/                                                             | "Poppy Field", Valentina D'Efilippo and Nicolas Pigelet, 2014                                                                                        |
| `dubois-occupations-georgia.jpg`                  | https://www.loc.gov/pictures/collection/anedub/item/2005676812/ (via Wikimedia Commons) | W. E. B. Du Bois, "Occupations of Negroes and Whites in Georgia", 1900. Public domain                                                                |
| `science-station-model.gif`                       | https://commons.wikimedia.org/wiki/File:Station_model.gif                               | US National Weather Service. Public domain (US government)                                                                                           |
| `science-wind-barbs.gif`                          | https://commons.wikimedia.org/wiki/File:Wind_barbs.gif                                  | Wikipedia user Thegreatdr. Public domain                                                                                                             |

Not saved: Kuijpers legend (SVG only, URL in entry 25); OddityViz, A View on Despair, Going Gray (available images do not show the legend); Behance pages (HTTP 403).
