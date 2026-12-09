# Precedent survey

PRECEDENT SURVEY: COORDINATE TRANSFORMS, AXES AND GRIDS UNDER NONLINEAR COORDS
(Research only. No repository was touched. Each item is marked VERIFIED (read in the docs or source this session) or MEMORY (my recall, not re-checked).)

================================================================== 0. HEADLINE FINDINGS
==================================================================

- Every system uses the same core mechanism. A forward point function is applied after the data is resampled into short pieces ("munching"). The things that differ are the parts around it: an inverse, how the visible domain is found, clipping and seams, and how axes and grids are made.
- The best precedent for the axes/grid design is matplotlib `axisartist.GridHelperCurveLinear(aux_trans, extreme_finder, grid_locator1/2, tick_formatter1/2)`. You give a forward/inverse pair. It samples the inverse over the view to find the coordinate range (the "extreme finder"), picks ticks in curved space, draws iso-lines as grid lines, and lets you add a "floating axis" along any iso-line: `new_floating_axis(nth_coord, value)`.
- The best precedent for the `along` coord is the pgf curvilinear library: `\pgfpointcurvilinearbezierorthogonal{x}{y}` maps (x, y) to B(x) + y·P(x). Here B(x) is the point at arc-length distance x along an installed Bezier curve, and P(x) is the unit normal at that point. Its source comment says that if B is a circle, the result is "essentially" the polar coordinate system. That is exactly "arc length along a path, with offset as the second axis".
- No system draws targets 1 (Du Bois folded/spiral bar), 2 (equal-area bottle), 4 (Denes solids) or 5 (spiral periodic tables) natively. Design tools (Inkscape Bend / Pattern Along Path, Illustrator Art brush / Envelope) and TikZ nonlinear transforms come closest for 1 and 3.
- Circos-style plots are modeled everywhere as sectors x tracks = cells, each cell with its own independent x/y data coordinates. That matches "spread of sectors along theta x stack of tracks along r under one polar coord". The gaps it leaves are listed in section 10.
- Name conflicts to watch:
  - "wrap": GPL `wrap()` and Few's "wrapped bar graph" both mean wrapping facets or columns, not Du Bois's folded bar.
  - "graticule" (geo only) versus "grid".
  - Ternary axis names: by position (T/L/R, t/l/r), by letter (a/b/c), or x/y/z.
  - "stretch" means different things in SVG, pgf and Illustrator.

==================================================================

1. # ggplot2 (+ extensions)
   MODEL. The user adds `coord_*()`. A Coord is a ggproto object. Stats and positions run first. Then the coord transforms positions (coord transform happens AFTER stats, unlike scale transforms). Unit of extension: subclass a Coord (often CoordCartesian), override methods, and wrap it in a constructor.
   Coord methods (VERIFIED, https://ggplot2.tidyverse.org/reference/Coord.html):

- Setup: setup_params, setup_data, setup_layout, modify_scales, setup_panel_params, setup_panel_guides, train_panel_guides.
- Geometry: transform(data, panel_params), distance(x, y, panel_params), backtransform_range(panel_params), range(panel_params).
- Drawing: draw_panel, render_fg, render_bg (draws panel.grid), labels, aspect, render_axis_h / render_axis_v.
- Flags: is_linear(), is_free().
- Doc example: `CoordJitter <- ggproto("CoordJitter", CoordCartesian, is_linear = function() FALSE, transform = function(self, data, panel_params) {...})`.

RESAMPLING (VERIFIED, source https://github.com/tidyverse/ggplot2/blob/main/R/coord-munch.R):

- Signature: `coord_munch(coord, data, range, segment_length = 0.01, is_closed = FALSE)`.
- If `coord$is_linear()` is true, it just transforms. Otherwise it computes `dist <- coord$distance(x, y, range)` in data space and splits each segment into `pmin(pmax(floor(dist/segment_length),1),1e4)` pieces.
- The distance is coord-specific: Euclidean, central angle for sf, and for polar the arc length normalized by the maximum spiral length.
- Infinite values are clamped through `backtransform_range`.
- Munching happens in data space. `transform()` is applied last.

COORDS (VERIFIED):

- `coord_polar(theta = "x", start = 0, direction = 1, clip = "on")`. Superseded by coord_radial.
- `coord_radial(theta = "x", start = 0, end = NULL, thetalim = NULL, rlim = NULL, expand = TRUE, clip = "off", r.axis.inside = NULL, rotate.angle = FALSE, inner.radius = 0, reverse = "none")`.
  - `reverse` takes "none" | "theta" | "r" | "thetar".
  - `inner.radius` is in [0, 1].
  - `r.axis.inside` takes NULL (decide by whether the arc is a full circle) or a numeric angle.
  - `rotate.angle = TRUE` rotates the `angle` aesthetic to match theta, for text.
  - Guides: `guides(r =, theta =, r.sec =, theta.sec =)`. theta.sec only makes sense when inner.radius > 0.
  - https://ggplot2.tidyverse.org/reference/coord_radial.html
- `guide_axis_theta(title, theme, angle, minor.ticks, cap, order, position)`. https://ggplot2.tidyverse.org/reference/guide_axis_theta.html
- `coord_transform(x = "identity", y = "identity", xlim, ylim, clip, expand, reverse)`. `coord_trans()` is deprecated in its favor. The coord is separable (one transform per axis), so straight lines may curve. https://ggplot2.tidyverse.org/reference/coord_transform.html
- `coord_sf(crs, default_crs, datum = st_crs(4326), label_graticule, label_axes = "--EN", lims_method = "cross", ndiscr = 100, ...)`.
  - Graticules (meridians and parallels) are made in the `datum` CRS.
  - `ndiscr` is the number of segments used to discretize each graticule line.
  - Labels: `label_graticule = "SW"` picks which END of each graticule line gets a label (N/S for meridians, E/W for parallels). `label_axes = "--EN"` (or `list(bottom="E", left="N")`) assigns graticule families to panel sides.
  - https://ggplot2.tidyverse.org/reference/ggsf.html
    TEXT: geoms are not bent. `rotate.angle` only rotates text.
- geomtextpath (VERIFIED, https://allancameron.github.io/geomtextpath/): `geom_textpath(label, vjust, hjust, offset, text_only, gap, upright, halign, straight, padding, text_smoothing, rich, remove_long, spacing)`.
  - Each letter is placed and rotated along the path but "the letters are only rotated, and do not undergo any change in shape".
  - `hjust` takes 0..1 or keywords like "xmid", "ymax", "auto".
  - `offset` overrides `vjust`.
  - `coord_curvedpolar()` = coord_polar with curved theta labels, e.g. `clock(19:15) + coord_curvedpolar()`.
- ggtern (VERIFIED in part, https://search.r-project.org/CRAN/refmans/ggtern/html/coord_tern.html, rdocumentation):
  - `ggtern(data, aes(x, y, z))`, `coord_tern(Tlim, Llim, Rlim, expand)`.
  - Older versions had `coord_tern(T = getOption("tern.default.T"), L = ..., R = ...)` to map T/L/R (top/left/right apexes) onto x/y/z.
  - Scales: `scale_T_continuous`, `scale_L_continuous`, `scale_R_continuous`.
  - Grid via theme elements `tern.panel.grid.major` (with T/L/R children).
  - Precession: `theme_clockwise()` / `theme_anticlockwise()` (= `theme(tern.axis.clockwise = ...)`), plus `theme_showarrows()`.
  - Geoms need an extra `z` (geom_segment needs `z` and `zend`).
  - Normalization is not documented on the coord page (MEMORY: ggtern closes the composition internally).
- ggforce (VERIFIED, https://ggforce.data-imaginist.com/reference/linear_trans.html): `linear_trans(rotate(a), shear(1,0), translate(x1,y1))`, i.e. composable affine trans objects with `$transform(x, y, ...)`. This is a data transform, not a coord.

SNIPPET:
ggplot(mtcars, aes(disp, mpg)) + geom_point() +
coord_radial(start = -0.4*pi, end = 0.4*pi, inner.radius = 0.3, thetalim = c(200,300), rlim = c(15,30))

================================================================== 2. matplotlib (+ mpltern)
==================================================================
MODEL. Transforms are composable objects: `transData = transProjection + transAffine + transAxes`. A custom projection is an `Axes` subclass with a `name`, registered with `register_projection(cls)` and used as `subplot(projection="name")`.
A Transform subclass sets:

- `input_dims = output_dims = 2`
- `transform_non_affine(xy)`
- `transform_path_non_affine(path)`
- `inverted()`
  Resampling (VERIFIED in the Hammer example, https://matplotlib.org/stable/gallery/misc/custom_projection.html): `ipath = path.interpolated(self._resolution); return Path(self.transform(ipath.vertices), ipath.codes)` with `RESOLUTION = 75` steps per segment. This is fixed, not adaptive.
  Grid in the GeoAxes example: `set_longitude_grid(30)`, `set_latitude_grid(15)`, `set_longitude_grid_ends(75)`, with ticks drawn by FixedLocator. Clipping goes through `_gen_axes_patch` (a Circle) and `_gen_axes_spines`.
  MEMORY (not re-verified): PolarAxes turns constant-r segments into arcs, and lines get `_interpolation_steps`.

axisartist curvilinear grids (VERIFIED, https://matplotlib.org/stable/users/explain/toolkits/axisartist.html, https://matplotlib.org/stable/gallery/axisartist/demo_curvelinear_grid.html):

- `GridHelperCurveLinear(aux_trans, extreme_finder=None, grid_locator1=None, grid_locator2=None, tick_formatter1=None, tick_formatter2=None)`.
- `aux_trans` is a Transform OR a tuple `(tr, inv_tr)` of plain functions: "from curved coordinate to rectlinear coordinate" and back.
- "while ticks and grids are drawn for curved coordinate, the data transform of the axes itself (ax.transData) is still rectilinear". Data in curved coords goes through a parasite axes: `ax2 = ax1.get_aux_axes(tr)`.
- `angle_helper.ExtremeFinderCycle(nx=20, ny=20, lon_cycle=360, lat_cycle=None, lon_minmax=None, lat_minmax=(0, np.inf))` samples nx x ny points to find the coordinate range in view, handling periodic coordinates and limits.
- Locators and formatters: `angle_helper.LocatorDMS(12)` / `FormatterDMS()` / `LocatorHMS` / `FormatterHMS`. These are not ordinary matplotlib Locators.
- "in curvilinear coordinate, a gridline may not cross axis-lines (i.e., no associated ticks)". Grid lines are decoupled from ticks.
- Floating axis: `ax.axis["lat"] = ax.new_floating_axis(0, 60)`, an axis along the iso-line where coordinate 0 equals 60. Also `new_fixed_axis(loc="right", offset=(20,0))`.
- Orientation vocabulary: `axis_direction` ("bottom"/"left"/"top"/"right" presets), `ticklabel_direction` and `label_direction` ("+"/"-" side of the reference direction).
- Floating (bounded) panels: `floating_axes.GridHelperCurveLinear(tr, extremes=(ra0, ra1, cz0, cz1), grid_locator1=..., ...)` with `axes_class=floating_axes.FloatingAxes`. This gives a sector or wedge with its own edges as axes (demo_floating_axes).
  SNIPPET:
  tr = Affine2D().scale(np.pi/180., 1.) + PolarAxes.PolarTransform()
  gh = GridHelperCurveLinear(tr, extreme_finder=angle_helper.ExtremeFinderCycle(20,20,lon_cycle=360,lat_cycle=None,lon_minmax=None,lat_minmax=(0,np.inf)), grid_locator1=angle_helper.LocatorDMS(12), tick_formatter1=angle_helper.FormatterDMS())
  ax = fig.add_subplot(axes_class=HostAxes, grid_helper=gh); ax.axis["lat"] = ax.new_floating_axis(0, 60)

mpltern (VERIFIED, https://mpltern.readthedocs.io/en/latest/basic_usage.html):

- `ax = plt.subplot(projection="ternary", ternary_sum=100.0)`, then `ax.plot(t, l, r)`. Points are given as t(op), l(eft), r(ight) instead of x, y.
- Labels: `ax.set_tlabel / set_llabel / set_rlabel`. Grid: `ax.grid()`.
- Axes: `ax.taxis / laxis / raxis` with `.set_ticks_position('tick1'|'tick2'|'both')` and matching label positions (https://mpltern.readthedocs.io/en/latest/gallery/axis_and_tick/10.tick_position.html). This tick1/tick2 switch is how the clockwise or counterclockwise reading is chosen. The docs do not use the word "clockwise".
- There is also a USDA soil-texture gallery example: https://mpltern.readthedocs.io/en/latest/gallery/miscellaneous/soil_texture.html

================================================================== 3. d3
==================================================================
MODEL (VERIFIED, https://d3js.org/d3-geo/projection):

- A projection is a STREAM transform. Its pipeline: "converted to radians, rotated on three axes, clipped to the small circle or cut along the antimeridian, and lastly projected to the plane with adaptive resampling, scale and translation."
- Unit of extension: a RAW projection `project(lambda, phi) -> [x, y]` in radians, unit-scale, with optional `project.invert(x, y)`.
  - `d3.geoProjection(raw)` adds scale, translate, center, rotate, clipping and resampling.
  - `d3.geoProjectionMutator(factory)` returns `mutate(params...)` for parameterized projections, e.g. `projection.parallels = _ => mutate(phi0=..., phi1=...)`.
  - `d3.geoTransform({point(x,y){ this.stream.point(...) }})` is a planar, non-spherical transform with no resampling.
- Clipping and seams:
  - `projection.preclip(fn)` is spherical clipping: `clipAngle(deg)` for a small circle, or null for antimeridian cutting.
  - `projection.postclip(fn)` / `clipExtent([[x0,y0],[x1,y1]])` clip in the plane.
- Resampling: `projection.precision(px)` is an adaptive (Douglas–Peucker-like) threshold, default √0.5 ≈ 0.707 px.
- Fitting: `fitExtent([[x0,y0],[x1,y1]], geojson)`, `fitSize([w,h], obj)`, `fitWidth`, `fitHeight`.
- Grid: `d3.geoGraticule()` (MEMORY for the option list: `.step`, `.stepMajor`, `.stepMinor`, `.extent`, `.extentMajor`, `.extentMinor`, `.precision`, `.lines()`, `.outline()`; also `d3.geoGraticule10()`). Graticule lines are ordinary GeoJSON pushed through the same projection, so they get resampled and clipped like data.
- Axes: none. d3-geo has no ticks or axis labels.
- Interrupted projections (VERIFIED, https://github.com/d3/d3-geo-projection): `d3.geoInterrupt(raw, lobes)`. `lobes = [northHemilobes, southHemilobes]`, each an array of triangles [start, mid, end] in degrees. Also `interrupted.lobes()`. These typically need clipping to the sphere.
- Polyhedral projections (VERIFIED, https://github.com/d3/d3-geo-polygon):
  - `geoPolyhedral(tree, face)`, where `tree` is "a spanning tree of polygon face nodes" (each node gets a `node.transform`) and `face(lambda, phi)` returns the node a point belongs to.
  - `geoPolyhedralVoronoi(parents, polygons, faceProjection, faceFind)`.
  - Ready-made: `geoCubic`, `geoDodecahedral`, `geoRhombic`, `geoDeltoidal`, `geoIcosahedral`, `geoAirocean`, `geoCahillKeyes`, `geoImago`, `geoTetrahedralLee`, `geoCox`, `geoPolyhedralButterfly`, `geoPolyhedralCollignon`, `geoPolyhedralWaterman`.
  - Seams are declared implicitly: by the face tree (which faces are hinged to which parent) plus `geoClipPolygon(geojsonPolygon)` as the preclip. The word "seam" is not used.
- Radial (VERIFIED, https://d3js.org/d3-scale/linear#scaleRadial): `d3.scaleRadial(domain, range)`. "the range is internally squared so that an input value corresponds linearly to the squared output value", for when "the input value [should] correspond to the area of a graphical mark and the mark is specified by radius". This is the d3 equal-area-in-r precedent.
  `d3.lineRadial().angle().radius()` / `areaRadial()` (MEMORY): each point is converted to Cartesian and then the curve interpolator runs in Cartesian space, so there is NO resampling along arcs.
  SNIPPET:
  const mercator = d3.geoProjection((x, y) => [x, Math.log(Math.tan(Math.PI/4 + y/2))]);
  d3.geoPath(d3.geoOrthographic().fitSize([w,h], {type:"Sphere"}))(d3.geoGraticule10());

================================================================== 4. Observable Plot
==================================================================
(VERIFIED from https://raw.githubusercontent.com/observablehq/plot/main/docs/features/projections.md; observablehq.com returned 429.)

- `projection:` can be a name string, an object `{type, domain, inset, rotate, parallels, precision, clip}`, a D3 projection, or a function `({width, height}) => d3Projection`.
- `domain` is a GeoJSON object fitted to the frame. `clip` takes "frame"/true (default), and others.
- The geo mark is projection-aware (adaptive sampling, antimeridian cutting, clipping). For other marks, "Plot applies the projection in place of the x and y scales". Any mark with continuous x/y works. x1/y1/x2/y2 pairs are projected as two points. The line mark draws geodesics.
- "Marks that require band scales (bars, cells, and ticks) cannot be used with projections." Neither can one-dimensional rules.
- Marks: `Plot.graticule()`, `Plot.sphere()`.
- No axes: x/y scales are replaced and no axes are drawn under a projection. The doc does not discuss axes.
  SNIPPET:
  Plot.plot({ projection: ({width, height}) => d3.geoAzimuthalEquidistant().rotate([0,90]).translate([width/2,height/2]).scale(width).clipAngle(40), marks: [Plot.graticule(), Plot.geo(land), Plot.frame()] })

================================================================== 5. Vega / Vega-Lite
==================================================================

- Vega `projections: [{name, type, clipAngle, clipExtent, scale, translate, center, rotate, parallels, precision, pointRadius, fit, extent, size}]`.
- Custom type: `vega.projection('winkel3', geoWinkel3)` registers a d3 projection factory (VERIFIED, https://vega.github.io/vega/docs/projections/). The `vega-projection-extended` package registers all of them.
- Graticule transform and geoshape/geopath marks: MEMORY.
- There is no general coord. Polar exists only as the arc mark with `theta`/`radius` channels (MEMORY: the Vega-Lite radial example uses `scale: {type: "sqrt", zero: true}` on radius for equal area).
- Ternary is built entirely by hand (VERIFIED, https://vega.github.io/vega-lite/examples/ternary.html):
  - calculate transforms: total, then percents, then `x = 0.5*(2*low_percent + medium_percent)` and `y = 0.866*medium_percent`.
  - The triangle regions are `line` marks with `interpolate: "linear-closed"`.
  - Grid lines are hand-written `rule` data rows with x, y, x2, y2 and `strokeDash: [2,2]`.
  - Axes are disabled: `config.axis.disable: true`, `view.stroke: transparent`.

================================================================== 6. Plotly
==================================================================
(VERIFIED unless noted)

- Polar (https://plotly.com/python/reference/layout/polar/): `layout.polar` with `sector` (default [0, 360]), `hole` (fraction of radius), `gridshape` ("circular" | "linear", which draws polygon grids for category angular axes).
  - `angularaxis` has `rotation`, `direction` ("counterclockwise" | "clockwise"), `period`, `thetaunit`, `type`.
  - `radialaxis` has `angle` (the angle the radial axis is drawn along) and `side` ("clockwise" | "counterclockwise", the side the ticks are on).
- Ternary (https://plotly.com/python/ternary-plots/, https://plotly.com/python/reference/layout/ternary/):
  - Traces: `go.Scatterternary(a=, b=, c=)` / `px.scatter_ternary(df, a=, b=, c=)`.
  - `layout.ternary.sum` is "The number each triplet should sum to, and the maximum range of each axis".
  - Axes are `aaxis / baxis / caxis`, each with `min` (the max is implied by the sum minus the other mins), `ticks` ("inside"/"outside"), `showgrid`, `gridcolor`, `tickangle`, `title`, and so on.
  - Which corner each axis occupies is not stated in the docs. MEMORY: a is at the top, b at bottom-left, c at bottom-right.
- Smith (https://plotly.com/python/smith-charts/): `go.Scattersmith(real=, imag=)`, `layout.smith.realaxis / imaginaryaxis`.
- Carpet (https://plotly.com/python/carpet-plot/):
  - `go.Carpet(a=, b=, x=, y=, aaxis=dict(tickprefix, ticksuffix, smoothing, minorgridcount, cheatertype), baxis=..., cheaterslope=)`.
  - The user supplies the curvilinear grid as sampled (a, b) -> (x, y) node positions, either flat arrays or 2D arrays (a along the inner arrays, b along the outer).
  - If x is omitted, a "cheater plot" uses x = a + cheaterslope·b.
  - Traces `scattercarpet` / `contourcarpet` then take a, b coordinates on that grid (MEMORY: they reference it with `carpet=` id).
  - The interpolation inside cells is not documented on that page. `smoothing` is an axis option (MEMORY: 0 to 1.3, bicubic).
  - This is the only mainstream system where a user defines a new 2D coordinate system purely BY DATA (a sampled grid) and gets axes, grid lines and minor grids for free.

================================================================== 7. Makie.jl
==================================================================
(VERIFIED, https://docs.makie.org/stable/reference/blocks/polaraxis, https://docs.makie.org/stable/explanations/transformations)

- `PolarAxis` attributes: `radius_at_origin`, `rlimits` (default (:origin, nothing)), `thetalimits` (default (0, 2pi)), `theta_0`, `direction` (±1), `rticks = LinearTicks(4)`, `thetaticks = AngularTicks(180/pi, "°")`, `rgridvisible`, `thetagridvisible`, `theta_as_x`, `clip`, `clip_r`, `rtickangle`, and `sample_density = 90` ("The density at which curved lines are sampled. (grid lines, spine lines, clip)").
- `transform_func` exists on every scene and plot, is inherited by children, and is applied after dimension conversions and before the model matrix. It can be:
  - a tuple of per-dimension functions: `Transformation((x->2x, y->0.5y))`
  - a point function: `Makie.PointTrans{2}(xy -> Point(xy[2], xy[1]))`
  - any function with a custom `Makie.apply_transform`.
- Extra hooks: `inverse_transform` (used for Axis limits), `defaultlimits(f)`, `defined_interval(f)`, `apply_transform_to_direction`. `ReversibleScale` bundles forward, inverse, limits and interval.
- The page does not explain how grid lines are made under an arbitrary transform_func. MEMORY: Axis uses transform_func only for separable xscale/yscale.
- GeoMakie (https://geo.makie.org/stable/introduction): `GeoAxis(fig[1,1]; dest = "+proj=wintri")` with source/dest PROJ strings and a `geoformat_ticklabels` formatter. Graticule sampling is not documented there.

================================================================== 8. TikZ / pgf / pgfplots
==================================================================

- Coordinate vs canvas transformations (VERIFIED, https://tikz.dev/base-transformations):
  - Coordinate transforms apply "only to coordinates", not to line width, shadings or text. pgf tracks them, so node coordinates stay correct.
  - Canvas transforms affect "everything", including text and line thickness. They are driver-level and untracked.
- Nonlinear transforms (VERIFIED, same page):
  - `\pgftransformnonlinear{code}` maps `\pgf@x`/`\pgf@y` in place.
  - Lines become degenerate Beziers. A curve is split at t = 0.5 while control-point distance exceeds `\pgfsettransformnonlinearflatness{5pt}` (initially 5pt). This is adaptive resampling.
  - Text: "it is not possible to apply nonlinear transformations to, say, text". `\pgftext`/nodes use the local linear approximation at their anchor.
  - `\pgfapproximatenonlineartransformation` (replace with the local linearization) and `\pgfapproximatenonlineartranslation` (move only the origin, so text is not distorted).
  - TikZ key `transform shape nonlinear` (VERIFIED in tikz.code.tex).
- Curvilinear library, the `along` precedent (VERIFIED from TeX Live source pgflibrarycurvilinear.code.tex, LPPL, CTAN https://ctan.org/pkg/pgf):
  - `\pgfsetcurvilinearbeziercurve{start}{c1}{c2}{end}` installs a Bezier curve and precomputes a 4-point length-to-time lookup table. It is "not particularly precise" and best near the start of the curve.
  - `\pgfcurvilineardistancetotime{d}`.
  - `\pgfpointcurvilinearbezierorthogonal{x}{y}`: "the x-axis 'goes along' the Bezier curve ... and the y-axis is always perpendicular ... (x,y) would be mapped to B(x) + y\*P(x). As an example, if B is a circle, then the corresponding curvilinear coordinate system is (essentially, except for an offset in the y value) the polar coordinate system."
  - `\pgfpointcurvilinearbezierpolar{x}{y}` takes the point at distance d along the curve and rotates it about B(0) by angle r.
  - Limitation: only ONE cubic segment.
- Text along path (VERIFIED from tikzlibrarydecorations.text source):
  - `decoration={text along path, text={...}, text align={left|right|center, left indent, right indent, fit to path, fit to path stretching spaces}, raise=..., reverse path}`.
  - `text effects along path` with keys `character count`, `letter count`, `word count`, `every character`, `characters`, `reverse text`, `group letters`, `replace characters`, `scale text to path`, `fit text to path`, `path from text`, `character widths`.
  - Glyphs are placed and rotated, not deformed.
- pgfplots (VERIFIED from the pgfplots manual in TeX Live 2019):
  - `\begin{polaraxis}`. Input can be switched per plot with `data cs=cart|polar|polarrad` ("every axis type has its own coordinate system").
  - `\begin{smithchart}` (= `axis type=smithchart`), with `smithchart mirrored`, `few smithchart ticks` / `many smithchart ticks`. Ticks and grid come from "three manually tuned sets of grid lines".
  - `\begin{ternaryaxis}[xlabel=A, ylabel=B, zlabel=C]` with `\addplot3 coordinates {(x,y,z)}`. `ternary limits relative=true|false` (initially true) gives tick labels 0..100 relative to xmin/xmax etc., or absolute data ranges. Ternary is "three-component systems such that the sum of them yields 100%". Also has a `tieline` plot handler.
  - Separable user transforms: `x coord trafo/.code` and `x coord inv trafo/.code` (the inverse is applied to tick labels).

================================================================== 9. SVG / CSS / Canvas; design tools; warp.js
==================================================================

- SVG `<textPath>` (VERIFIED, https://developer.mozilla.org/en-US/docs/Web/SVG/Reference/Element/textPath):
  - Attributes: `href`, `path` (SVG 2), `startOffset`, `method` (align | stretch), `spacing` (auto | exact), `side` (left | right, SVG 2), `textLength`, `lengthAdjust` (spacing | spacingAndGlyphs).
  - Glyphs are positioned and rotated along the path. `method="stretch"` is meant to warp glyph outlines, but browser support for method, spacing and side is patchy (MEMORY; MDN marks parts as varying support).
  - SVG has no general nonlinear warp of paths. CSS transforms and canvas setTransform are affine only (MEMORY: CSS `perspective` / matrix3d gives a projective transform).
- Illustrator (VERIFIED via https://logosbynick.com/?p=20228; Adobe helpx returned 403):
  - Object > Envelope Distort > Make with Warp. The 15 Style presets: Arc, Arc Lower, Arc Upper, Arch, Bulge, Shell Lower, Shell Upper, Flag, Wave, Fish, Rise, Fisheye, Inflate, Squeeze, Twist. Controls: Horizontal/Vertical, Bend %, Distortion Horizontal % / Vertical %.
  - Make with Mesh (Rows, Columns of control points).
  - Make with Top Object (the top shape becomes the envelope).
  - Also Reset with Warp, Release, Expand.
  - Envelope Options (Fidelity, Distort Appearance, Distort Linear Gradients, Distort Pattern Fills): MEMORY.
  - Reference link only, not downloaded: https://helpx.adobe.com/illustrator/using/reshape-with-envelopes.html
  - Type on a Path effects (VERIFIED via the Adobe learn page https://learn.adobe.com/illustrator/using/creating-type-path.html): Rainbow (default, baseline follows the tangent), Skew (vertical edges stay vertical), 3D Ribbon, Stair Step, Gravity. Align to Path: Baseline (default), Ascender, Descender, Center. Also Flip and Spacing.
  - Art brush ("Stretch to fit stroke length" / "Scale proportionately") and Pattern brush ("Stretch to fit" / "Add space to fit" / "Approximate path"): MEMORY, not verified.
- Inkscape Live Path Effects (https://inkscape-manuals.readthedocs.io/en/1.3/live-path-effects.html, https://wiki.inkscape.org/wiki/Bend_Path, https://wiki.inkscape.org/wiki/Envelope_Deformation):
  - Bend: "bend it along a custom path".
  - Pattern Along Path: a pattern "stretched and/or repeated along a skeleton path".
  - Perspective/Envelope: 4 corner handles.
  - Envelope Deformation and Lattice Deformation 2 exist (Lattice is a grid of control points).
  - Parameter names, MEMORY, not verified: Pattern Along Path has "Pattern copies: Single / Single, stretched / Repeated / Repeated, stretched", "Width", "Spacing", "Normal offset", "Tangential offset", "Pattern is vertical", "Fuse nearby ends". Bend has "Width", "Original path is vertical". Envelope Deformation has "Top/Right/Bottom/Left bend path".
- Figma: native Text on a path shipped with Figma Draw on 2025-05-07 (forum staff post). Plugin API: `figma.createTextPath(node, startSegment, startPosition)` (https://developers.figma.com/docs/plugins/api/properties/figma-createtextpath). I found no native shape-bend or envelope tool. Affinity: not researched.
- warp.js (VERIFIED, https://github.com/benjamminf/warpjs):
  - `const warp = new Warp(svg); warp.interpolate(4); warp.transform(([x, y]) => [x, y + 4*Math.sin(x/16)])`.
  - `interpolate(threshold)` adds points before the warp. `extrapolate(threshold)` simplifies after it. `preInterpolate(transformer, threshold)` subdivides using a transformed preview.
  - This is the cleanest "point function + resample" API for warping arbitrary SVG, including outlined text.

================================================================== 10. Circular genomics
==================================================================
circlize (VERIFIED, https://jokergoo.github.io/circlize_book/book/circular-layout.html and the reference pages):

- Three coordinate levels: data coordinate (per cell), polar coordinate, canvas coordinate (x, y in -1..1, unit circle). "Each cell has its own data coordinate and they are independent."
- `circos.par(start.degree = 0, gap.degree/gap.after = 1, clock.wise = TRUE, track.margin = c(0.01,0.01), cell.padding = c(0.02,1,0.02,1), track.height = 0.2, canvas.xlim/ylim = c(-1,1), unit.circle.segments = 500, ...)`. Sector-allocation parameters must be set before `circos.initialize()`. `circos.clear()` resets them.
- `circos.initialize(sectors, x= | xlim=)`: sector width is proportional to its x range, and order follows factor levels.
- `circos.track(sectors, ylim=c(0,1), panel.fun = function(x, y) {...}, track.height=)`: one y range per track. Tracks stack from the OUTSIDE IN. track.height is a fraction of the unit radius.
- Bending: "curves are simulated by a series of straight lines", with segment count from `unit.circle.segments`. `circos.lines(..., straight = TRUE)` turns bending off for radial lines (compare GPL `preserveStraightLines()`).
- `circos.axis(h = "top"|"bottom"|num, major.at, labels.facing = "inside", direction = c("outside","inside"), minor.ticks = 4, major.tick.length = mm_y(1), sector.index, track.index)` gives a per-cell x axis on the top or bottom edge of a track.
- `circos.text(facing = "inside"|"outside"|"reverse.clockwise"|"clockwise"|"downward"|"bending"|"bending.inside"|"bending.outside", niceFacing = TRUE)`.
- `circos.link(sector.index1, point1, sector.index2, point2, rou, rou1, rou2, h, h.ratio = 0.5, w = 1, directional = 0|1|-1|2, arr.type = "triangle"|"big.arrow", ...)`.
  - A point is either one value (a line) or a 2-vector interval (a ribbon/belt).
  - The link is a quadratic Bezier in canvas space whose ends sit at radius `rou` (default: the inside of the innermost track).
  - `chordDiagram()` builds on these.
    pyCirclize (VERIFIED, https://github.com/moshi4/pyCirclize, MIT):
- `Circos(sectors={"A":10,...}, space=5, start=-270, end=30)`.
- `sector.add_track((80, 100), r_pad_ratio=0.1)`: radii are ABSOLUTE on a 0..100 scale. Text is placed at r=110.
- `track.axis()`, `track.xticks_by_interval(interval=1)`, `track.line/scatter/bar`.
- `circos.link(("A", 0, 3), ("B", 15, 12), color=..., direction=1)`: each end is (sector, start, end).
- `Circos.chord_diagram(matrix_df, space=5, cmap=..., link_kws=...)`.
  Circos (Krzywinski):
- Config blocks: `<ideogram>` (with `<spacing> default = 0.01r`), `<ticks>`, `<plots><plot> type, r0, r1`, `<links><link> radius, bezier_radius`.
- Radii can be relative ("0.85r") or pixel offsets. MEMORY for the "p" suffix.
- Sources: Debian man page https://dyn.manpages.debian.org/testing/circos/circos.1.en.html and the Galaxy tutorial https://training.galaxyproject.org/topics/visualisation/tutorials/circos/tutorial.html. circos.ca had a certificate error, and a curl workaround was denied, so I did not read circos.ca directly.

What "spread sectors along theta x stack tracks along r under one polar coord" covers, and what it misses:

- Covered:
  - Per-sector independent x domain (each cell is its own scale).
  - Sector width proportional to the x range (spread with proportional sizing).
  - Gaps (spread spacing). Note that circlize and pyCirclize give gaps in DEGREES (angular units), not data units.
  - Tracks as bands.
  - Bars, lines and points bent by the polar coord.
- Not covered by nesting alone:
  (a) Links and chord ribbons. Their two ends live in DIFFERENT cells' data coordinates, and the curve between them is drawn in the parent canvas space as a Bezier through the interior. It is not a mark bent by the coord. This needs cross-cell refs plus an un-bent (canvas-space) connector, with a `rou`/`h` radius parameter.
  (b) Track radii are absolute in all three tools: circlize as a fraction of unit radius plus `track.margin` / `cell.padding`, pyCirclize as (r0, r1) on 0..100, Circos as `r0 = 0.8r`. They are not heights stacked from a size. Tracks stack outside-in.
  (c) Axis ticks on the OUTSIDE of a sector (circos.axis h="top", direction="outside"). This is a per-cell axis on a cell edge with outward ticks and facing-aware labels. It is not a single chart-level axis.
  (d) Text facing modes ("bending", "clockwise", niceFacing) belong to text, not to the coord.
  (e) "Straight" exceptions (straight radial lines).
  (f) Chord-diagram layout: sector size equals the row and column sums, and link widths are intervals inside the sector.

================================================================== 11. Ternary specifics, compared
==================================================================

- ggtern
  - Point names: aes x, y, z mapped onto T, L, R
  - Axis objects: scale_T/L/R_continuous; theme `tern.axis.*`, `tern.panel.grid.major.T/L/R`
  - Tick direction: theme_clockwise() / theme_anticlockwise()
  - Normalization: implicit (MEMORY)
- mpltern
  - Point names: plot(t, l, r)
  - Axis objects: taxis / laxis / raxis, set_tlabel...
  - Tick direction: set_ticks_position('tick1'|'tick2')
  - Normalization: `ternary_sum` (e.g. 100)
- Plotly
  - Point names: a, b, c
  - Axis objects: aaxis / baxis / caxis with `min`
  - Tick direction: no clockwise option documented; `ticks` inside/outside
  - Normalization: `ternary.sum`
- pgfplots
  - Point names: (x, y, z) via \addplot3
  - Axis objects: xlabel / ylabel / zlabel; xmin..zmax
  - Tick direction: not found in the manual excerpt
  - Normalization: `ternary limits relative` (0..100 relative ticks)
- Vega-Lite
  - Point names: none (manual x, y calc)
  - Axis objects: none (hand-drawn rules)
  - Tick direction: n/a
  - Normalization: manual percent calc
    Generalization: none of these treats ternary as the 2-simplex case of a general barycentric coord. All of them are hard-coded 3-component axes. MEMORY, not verified this session: R `compositions` (CoDA) plots D>3 compositions as a matrix of 3-part ternary sub-diagrams. Wilkinson puts "triangular coordinates" under projections onto the plane (see 12).

================================================================== 12. Wilkinson, The Grammar of Graphics (2nd ed. 2005), ch. 9
==================================================================

- VERIFIED from the publisher's reading sample (table of contents): ch. 9 "Coordinates" (pp. 179-254) has 9.1 Transformations of the Plane (180), 9.2 Projections onto the Plane (227), 9.3 3D Coordinate Systems (244), 9.4 High-Dimensional Spaces (248), 9.5 Tools and Coordinates (253), 9.6 Sequel. Guides are a separate ch. 12 (12.1 Scale Guides, 12.2 Annotation Guides). Sample: https://content.e-bookshelf.de/media/reading/L-872-13ff1ea6cd.pdf
- SECONDARY (http://mattsigal.github.io/InteractiveGraphics/):
  - Planar transformations: "Isometry (reflect, rotate, translate) and Similarity (dilate); Affine (shear, stretch), Projective (project), and Conformal".
  - Projections onto the plane: "Perspective projections; Triangular coordinates; Map projections".
  - Pie = stacked bar in polar.
- NOT VERIFIED: the exact subsection list, and any passages on polar, inversion, "bend", "warp" or "fisheye", or on guides under transformed coordinates. I could not get the book text through legitimate sources and did not use an unauthorized copy.
- Implemented descendant, VERIFIED (IBM SPSS GPL reference v31, https://www.ibm.com/docs/SSLVMB_31.0.0/pdf/GPL_Reference_Guide_for_IBM_SPSS_Statistics.pdf):
  - COORD types: `rect`, `polar`, `polar.theta`, `parallel`.
  - Transformation functions: `mirror`, `project`, `reflect`, `transpose`, `wrap`. Coords nest, e.g. `rect(dim(1,2), wrap())` and `polar(dim(...), <function>, <coord>)`.
  - Polar options: `startAngle()`, `reverse()`.
  - Element option `preserveStraightLines()`: "the graphic element is not curved in the space between points ... relevant only for graphic elements drawn in polar coordinates."
  - GPL `wrap()` WRAPS FACETS. It has nothing to do with wrapped bars.

================================================================== 13. Research literature on the targets
==================================================================

- Karduni, Wesslen, Cho, Dou. "Du Bois Wrapped Bar Chart: Visualizing Categorical Data with Disproportionate Values." CHI 2020, doi 10.1145/3313831.3376365, arXiv 2001.03271. Built in D3; crowdsourced study; wrapped bars made small values easier to read. It distinguishes itself from Stephen Few's "wrapped bar graph" (columns). https://arxiv.org/abs/2001.03271
- Bergstrom & West, "Principle of proportional ink": "the area of that shaded region should be directly proportional to the corresponding value" (from Tufte 1983). It criticizes radius-proportional bubbles. https://callingbullshit.org/tools/tools_proportional_ink.html
- PiCCL: Shi, Wang, Chen, Wang, Lee. "PiCCL: Data-Driven Mark Composition of Bespoke Pictorial Chart." IEEE VIS 2025, library piccl.js. https://aa.ieeevis.org/year/2025/program/paper_1513daf8-e0da-48f1-b800-f7b0975869ff.html. NOT VERIFIED: I could not find text confirming the bottle chart or its fill rule.
- Brehmer, Lee, Bach, Riche, Munzner. "Timelines Revisited" (TVCG 2017). Representation: linear, radial, grid, spiral, arbitrary. Scale: chronological, relative, logarithmic, sequential, sequential + interim duration. Layout: unified / faceted / segmented / faceted+segmented. https://timelinesrevisited.github.io, PDF https://aviz.fr/~bbach/timelines/Brehmer2016timelines.pdf. "arbitrary" is their name for a path-following timeline.
- Lampe, Correa, Ma, Hauser. "Curve-Centric Volume Reformation for Comparative Visualization" (TVCG 2009). One axis is aligned to arc length along a curve. https://vis.uib.no/publications/lampe09cuvicentric
- Calligrams:
  - Zou et al. "Legible Compact Calligrams" (SIGGRAPH 2016): path generation, alignment, deformation. https://www2.cs.sfu.ca/~haoz/pubs/zou_sig16_calli.pdf
  - Xu & Kaplan "Calligraphic Packing" (GI 2007): https://cgl.uwaterloo.ca/jiexu/paper/xu_GI07.pdf
  - Iluz et al. "Word-As-Image for Semantic Typography" (SIGGRAPH 2023), arXiv 2303.01818. The search result did not show the title, so the match is unconfirmed.
- Not found or not checked: Bertin on "elevation" vs circular constructions, a paper literally titled "Bending the axis", and "Parametric curves as axes". Weber, Alexa & Müller 2001 "Visualizing Time-Series on Spirals" is MEMORY only.

================================================================== 14. Agnes Denes, Isometric Systems in Isotropic Space: Map Projections (1973-80)
==================================================================
In each work, an accurate globe (graticule plus continents, hand-plotted at true lat/lon) is mapped onto a non-spherical 3D surface and drawn as a solid in isometric or perspective view. The drawings are not flat nets. The Snail image shows a graticule wireframe with continents in blue wash. Several works overlay a screenprinted plastic sheet.

- The Snail (1979, Whitney 2001.167): globe on a nautilus/snail shell. Whitney quotes Denes: "longitude and latitude lines were unraveled, points of intersection cut, continents allowed to drift". https://whitney.org/collection/works/13878. MoMA has a 1974 "Map Projection: Snail" (https://www.moma.org/collection/works/36481, 403 to fetch). NGA has "The Snail I" (https://www.nga.gov/artworks/127415-map-projections-snail-i).
- The Doughnut (1979, Whitney 2001.168; Met "tangent torus" 1980): a torus, where "the North Pole and the South Pole meet in the hole of the Doughnut". https://whitney.org/collection/works/13879, https://www.metmuseum.org/art/collection/search/492301
- The Hot Dog (1976, NGA): "A global map, including the continents and longitude and latitude lines, is formed into the shape of a columnar hot dog" that curves up at each end. https://www.nga.gov/artworks/127416-map-projections-hot-dog (403 to fetch; text from the search snippet).
- The Lemon (1974, Art Institute of Chicago): subtitled "prolate ovoid", pen and ink on graph paper. https://www.visualartsdb.com/artwork/aic-196068-isometric-systems-in-isotropic-space-map-projections-the-lemon-prolate-ovoid
- The Egg (NGA): https://www.nga.gov/artworks/127426-map-projections-egg
- The Cube (Met 1978, "Study of Distortions"): https://www.metmuseum.org/art/collection/search/482760. Reynolda House: https://reynoldahouse.emuseum.com/objects/211
- The Pyramid (Met 1980): https://www.metmuseum.org/art/collection/search/492300. RISD 1978 "(The World from Above)": https://risdmuseum.org/art-design/collection/isometric-systems-isotropic-space-map-projections-pyramid-world-above-20127
- Dodecahedron: the Whitney series text mentions it. No individual record found.
- Book: Study of Distortions (1979), at the Newberry and Center for Book Arts (https://collections.centerforbookarts.org/Detail/objects/268).
- Code reproductions: none found (no d3 or Observable notebook). The natural d3 route is a raw projection (lambda, phi) -> surface(u, v) -> isometric (x, y). Hidden-surface handling would need a custom preclip. I did not verify that this works.

================================================================== 15. Spiral periodic tables
==================================================================

- Benfey spiral (1960/1964): Commons "Periodic system Benfey format.svg" (CC BY-SA 4.0, Bastianow) and "Elementspiral.svg" (CC BY-SA 3.0, Mardeg).
- Clark "race track" (1933 J. Chem. Ed.; color version in LIFE, May 1949): Mark Leach database https://meta-synthesis.com/webbook/35_pt/pt_database.php?PT_id=276. Not downloaded; its license is unclear.
- Janet: the Commons "Taula periòdica de Janet.jpg" (PD, 1923) shows the helical "spires" on a cylinder unrolled into a stepped table, with labels "Génératrice de tangence", "Spires élémentaires". It is not explicitly labeled "left-step".

==================================================================
SYNTHESIS TABLE (a): how a user defines a NEW coordinate system
==================================================================
Each system is described under the same seven headings: forward, inverse, bounds/fit, clipping/seams, axes/ticks hook, grid hook, text.

- ggplot2 Coord
  - Forward: transform(data, panel_params)
  - Inverse: backtransform_range (ranges only)
  - Bounds/fit: setup_panel_params, range(), aspect()
  - Clipping/seams: clip = on/off; no seams
  - Axes/ticks hook: render_axis_h/v, setup/train_panel_guides, guide_axis_theta
  - Grid hook: render_bg (panel.grid); coord_sf uses ndiscr
  - Text: not bent; rotate.angle; geomtextpath does per-glyph placement
- matplotlib projection
  - Forward: Transform.transform_non_affine
  - Inverse: inverted() (required)
  - Bounds/fit: transAffine + set_xlim/ylim; axes patch
  - Clipping/seams: \_gen_axes_patch clips; no seams
  - Axes/ticks hook: locators/formatters + get\__axis_text_\_transform
  - Grid hook: set_longitude_grid etc. (custom per projection)
  - Text: not transformed
- matplotlib axisartist
  - Forward: (tr, inv_tr) functions or a Transform
  - Inverse: required
  - Bounds/fit: ExtremeFinderCycle(nx, ny, cycles, minmax); floating `extremes`
  - Clipping/seams: lon_cycle handles periodicity
  - Axes/ticks hook: grid_locator1/2, tick_formatter1/2, new_floating_axis(nth, value), axis_direction
  - Grid hook: Gridlines from the grid helper (iso-lines)
  - Text: tick labels oriented by axis_direction
- d3-geo
  - Forward: raw (lambda, phi) -> (x, y)
  - Inverse: raw.invert (optional)
  - Bounds/fit: fitExtent / fitSize / fitWidth / fitHeight; scale, translate, rotate
  - Clipping/seams: preclip (clipAngle, antimeridian, geoClipPolygon); postclip (clipExtent); geoInterrupt lobes; geoPolyhedral face tree
  - Axes/ticks hook: none
  - Grid hook: geoGraticule (+ outline), projected like data
  - Text: none (labels are positioned points)
- Observable Plot
  - Forward: d3 projection or a function returning one
  - Inverse: from d3
  - Bounds/fit: domain + inset
  - Clipping/seams: clip: frame / sphere / ...
  - Axes/ticks hook: none (x/y scales replaced)
  - Grid hook: Plot.graticule(), Plot.sphere()
  - Text: positioned, not bent
- Vega
  - Forward: registered d3 projection factory
  - Inverse: from d3
  - Bounds/fit: fit / extent / size
  - Clipping/seams: clipAngle, clipExtent
  - Axes/ticks hook: none
  - Grid hook: graticule transform (MEMORY)
  - Text: not bent
- Plotly carpet
  - Forward: sampled grid (a, b) -> (x, y) as data
  - Inverse: none
  - Bounds/fit: the grid itself
  - Clipping/seams: none
  - Axes/ticks hook: aaxis/baxis tick options
  - Grid hook: built in, plus minorgridcount
  - Text: not bent
- Makie
  - Forward: transform_func (tuple / PointTrans / apply_transform)
  - Inverse: inverse_transform (for limits)
  - Bounds/fit: defaultlimits, defined_interval
  - Clipping/seams: PolarAxis has `clip`, `clip_r`
  - Axes/ticks hook: PolarAxis rticks/thetaticks; generic: none documented
  - Grid hook: PolarAxis r/thetagridvisible, sample_density
  - Text: not bent
- pgf nonlinear
  - Forward: \pgftransformnonlinear{code}
  - Inverse: none
  - Bounds/fit: none
  - Clipping/seams: none
  - Axes/ticks hook: none (pgfplots has fixed axis types plus coord trafo / inv trafo)
  - Grid hook: none generic
  - Text: local linear approximation at the anchor; decorations.text places glyphs along a path
- warp.js
  - Forward: transform(([x, y]) => [x', y'])
  - Inverse: none
  - Bounds/fit: none
  - Clipping/seams: none
  - Axes/ticks hook: none
  - Grid hook: none
  - Text: only as outlined paths, which then warp fully
- circlize
  - Forward: fixed polar; per-cell data coordinates
  - Inverse: none
  - Bounds/fit: canvas.xlim/ylim, start.degree, gap.after
  - Clipping/seams: points.overflow.warning; gaps
  - Axes/ticks hook: circos.axis / circos.yaxis per cell
  - Grid hook: none built in (user draws)
  - Text: facing modes incl. "bending"

Resampling strategy, compared:

- ggplot2: fixed segment_length in data-normalized distance
- matplotlib: fixed steps per segment (75)
- d3: adaptive, screen-space Douglas–Peucker (0.707 px)
- pgf: adaptive Bezier bisection with a 5pt flatness
- Makie: sample_density
- circlize: unit.circle.segments
- warp.js: interpolate(threshold)

==================================================================
SYNTHESIS TABLE (b): which system draws each target natively
==================================================================

1. Du Bois folded/spiral bar
   - No system does it natively. The original study used bespoke D3 (Karduni et al.).
   - Closest: TikZ curvilinear (a rect under a Bezier-orthogonal nonlinear transform, one cubic segment only), e.g. `\pgfsetcurvilinearbeziercurve{...}{...}{...}{...}` then `\pgftransformnonlinear{\pgfpointcurvilinearbezierorthogonal{\pgf@x}{\pgf@y}}` and draw `(0,0) rectangle (L,w)` (MEMORY on the exact wiring).
   - Design tools: Inkscape Bend / Pattern Along Path on a drawn zigzag or spiral; Illustrator Art brush.
2. Equal-area bottle
   - No system does it natively.
   - Nearest primitives: d3 `scaleRadial` (area-true radius) and Vega-Lite `scale: {type: "sqrt"}`.
   - PiCCL's bottle: unverified.
3. Warped text
   - SVG: `<textPath href="#p" startOffset="50%" method="stretch">`
   - TikZ: `decoration={text along path, text={...}, text align=fit to path}`
   - ggplot2: `geom_textpath(aes(label=...), hjust="xmid")`
   - Illustrator: Envelope Distort > Make with Warp (Arc, Bulge, Flag, Fish, ...)
   - warp.js: `warp.transform(...)` on outlined text
   - Figma: text on a path (2025)
4. Denes solids
   - No system does it natively.
   - d3 `geoCubic()` / `geoDodecahedral()` draw UNFOLDED polyhedral nets, not Denes's 3D isometric view.
   - Torus, egg and snail would need a custom raw projection.
5. Spiral periodic tables
   - No system does it natively.
   - Partial: ggplot2 coord_radial and Plotly polar give rings, not a spiral.
6. Circos
   - Native: circlize (`circos.initialize(sectors, xlim=...); circos.track(ylim=c(0,1), panel.fun=function(x,y) circos.lines(x,y)); circos.link("a", c(1,3), "b", 5)`), pyCirclize (`sector.add_track((80,100)).bar(x,y); circos.link(("A",0,3),("B",15,12))`), and Circos config files.
7. Ternary
   - Native: ggtern (`ggtern(df, aes(x=sand, y=clay, z=silt)) + geom_point()`), Plotly (`px.scatter_ternary(df, a=, b=, c=)`), mpltern (`subplot(projection="ternary"); ax.plot(t,l,r)`), pgfplots (`\begin{ternaryaxis}\addplot3 ...`).
   - Vega-Lite by hand.

==================================================================
PRECEDENT NAMES MOST RELEVANT TO THE GOFISH CANDIDATES (with conflicts)
==================================================================

1. Path-following coord (arc length x normal offset):
   - pgf `curvilinear` / `\pgfpointcurvilinearbezierorthogonal` (x along, y perpendicular)
   - Inkscape "Bend", "Pattern Along Path", "Normal offset", "Tangential offset"
   - TikZ "text along path" and `raise`
   - SVG `startOffset`, `side`
   - geomtextpath `offset`, `hjust`
   - Brehmer's "arbitrary" timeline
   - Conflict: "along" is the most common English (Inkscape, TikZ). "bend" means a skeleton deformation in Inkscape but bending of graphics in general prose. "path" collides with SVG path data. "wrap" is a bad choice: GPL `wrap()` and Few's wrapped bars both mean facet or column wrapping.
2. Envelope / fit into outline:
   - Illustrator "Envelope Distort" (Make with Warp / Make with Mesh / Make with Top Object)
   - Inkscape "Envelope Deformation" (top/bottom/left/right bend paths) and "Perspective/Envelope"
   - "Lattice Deformation"
   - "envelope" is consistent across tools. Illustrator's "warp" means preset envelopes (Arc, Bulge, Flag, Fish, ...).
3. Equal length vs equal area parametrization:
   - d3 `scaleRadial` (area-true radius)
   - SVG `method="align|stretch"`, `lengthAdjust="spacing|spacingAndGlyphs"`
   - pgf `fit to path`, `fit to path stretching spaces`
   - Pattern-brush "Stretch to fit" / "Add space to fit" (MEMORY)
   - Bergstrom & West "proportional ink"
   - Conflict: "stretch" means glyph warping in SVG, scaling to length in pgf, and scaling pattern copies in Inkscape. No precedent names an "equal-area" parametrization option directly.
4. Spiral and its pitch/period:
   - No library precedent for a spiral coord. ggplot2, Plotly and Makie have none.
   - Wording exists only as Brehmer "spiral" (representation) and GoFish's own `Spacing.pitch()`.
   - Periodicity elsewhere: matplotlib `lon_cycle=360`, Plotly `angularaxis.period`.
5. Ternary coord and its axis names:
   - By position: ggtern T/L/R (Top/Left/Right) and mpltern t/l/r, taxis/laxis/raxis.
   - By letter: Plotly a/b/c, aaxis/baxis/caxis.
   - By coordinate: pgfplots x/y/z.
   - Normalization: `sum` (Plotly), `ternary_sum` (mpltern), `ternary limits relative` (pgfplots).
   - Conflict: position-based vs letter-based naming.
6. Grid lines:
   - "grid": matplotlib `ax.grid()`, Plotly `showgrid`/`gridcolor`, pgfplots `grid=major`, Makie `rgridvisible`/`thetagridvisible`, ggplot2 theme `panel.grid`
   - "graticule": d3 `geoGraticule`, Plot `graticule()`, coord_sf `datum` docs, geo only
   - "gridlines": matplotlib axisartist `Gridlines`
   - Conflict: "graticule" is geo-specific jargon. "grid" is the general term.
7. Sampling density:
   - `ndiscr` (coord_sf)
   - `segment_length` (coord_munch)
   - `precision` (d3 / Plot / Vega)
   - `sample_density` (Makie)
   - `unit.circle.segments` (circlize)
   - `interpolate(threshold)` (warp.js)
   - flatness (pgf)
8. Opting out of bending:
   - GPL `preserveStraightLines()`
   - circlize `straight = TRUE`
   - pgf `\pgfapproximatenonlineartransformation`
9. Axis placement under nonlinear coords:
   - ggplot2 `r.axis.inside`, `guides(r=, theta=, r.sec=, theta.sec=)`, coord_sf `label_axes="--EN"` and `label_graticule="SW"`
   - matplotlib `new_floating_axis(nth_coord, value)`, `axis_direction`, `ticklabel_direction`
   - Plotly `radialaxis.angle`, `radialaxis.side`
   - circlize `circos.axis(h="top", direction="outside", labels.facing=)`
   - mpltern `set_ticks_position('tick1'|'tick2')`
   - Makie `rtickangle`
   - Conflict: "side" means which side of the axis line the ticks are on (Plotly) versus a panel edge (ggplot2 position).
10. Partial polar and annulus:

- ggplot2 `start`/`end`/`inner.radius`
- Plotly `sector`/`hole`
- Makie `thetalimits`/`radius_at_origin`
- pyCirclize `start`/`end`
- circlize `start.degree`/`gap.after`
- Conflict: degrees vs radians (ggplot2 uses radians), and "hole" vs "inner.radius" vs "radius_at_origin".

11. Text facing on curves:

- circlize `facing="bending"|"inside"|"outside"|"clockwise"|...`, `niceFacing`
- geomtextpath `upright`
- Illustrator Rainbow / Skew / 3D Ribbon / Stair Step / Gravity
- ggplot2 `rotate.angle`

12. Fit to a box:

- d3 `fitExtent`/`fitSize`
- Plot `domain` + `inset`
- matplotlib `extremes` / ExtremeFinder

==================================================================
REFERENCE IMAGES (folder /Users/jmp/.claude/jobs/a2df996a/tmp/precedent/)
==================================================================

- dubois_city_rural_population_1890_spiral_LoC_PD.jpg
  - Source: LoC "[The Georgia Negro] City and rural population. 1890." https://www.loc.gov/item/2013650430/ (file https://tile.loc.gov/storage-services/service/pnp/ppmsca/33800/33873r.jpg)
  - License: "No known restrictions on publication."
- dubois_students_courses_folded_bar_LoC_PD.jpg (the "Industrial" bar folds back twice)
  - Source: LoC "Number of Negro students taking the various courses of study offered in Georgia schools." https://www.loc.gov/item/2013650436/ (file .../33879r.jpg)
  - License: no known restrictions.
- dubois_assessed_value_furniture_spiral_bars_LoC_PD.jpg (concentric spiral bars, one per year)
  - Source: LoC "Assessed value of household and kitchen furniture owned by Georgia Negroes." https://www.loc.gov/pictures/item/2013650445/ (file .../33887r.jpg)
  - License: LoC Du Bois collection, public domain. I read the rights advisory on the other two items, not on this one.
- benfey_spiral_periodic_table_CC-BY-SA-4.0.png
  - Source: https://commons.wikimedia.org/wiki/File:Periodic_system_Benfey_format.svg
  - License: CC BY-SA 4.0, by Bastianow, after Benfey. Polish labels.
- elementspiral_benfey_style_CC-BY-SA-3.0.png
  - Source: https://commons.wikimedia.org/wiki/File:Elementspiral.svg
  - License: CC BY-SA 3.0, by Mardeg.
- janet_periodic_table_1923_PD.jpg
  - Source: https://commons.wikimedia.org/wiki/File:Taula_peri%C3%B2dica_de_Janet.jpg
  - License: Public domain (Charles Janet).
- usda_soil_texture_triangle_PD.jpg
  - Source: https://commons.wikimedia.org/wiki/File:USDA_soil_texture_triangle.jpg
  - License: Public domain (User:Soil Physics).
  - Alternative: SoilTexture_USDA.svg, CC BY-SA 4.0.
- pycirclize_example01_sectors_tracks_links_MIT.png
  - Source: https://raw.githubusercontent.com/moshi4/pyCirclize/main/docs/images/example01.png
  - License: MIT (pyCirclize repo, (c) moshi4). It shows 5 sectors x 3 tracks, per-sector outer x ticks, and links.
- denes_snail_1979_whitney_COPYRIGHTED.jpg and denes_doughnut_1979_whitney_COPYRIGHTED.jpg
  - Source: Whitney Museum (https://whitney.org/collection/works/13878 and /13879; files https://whitneymedia.org/assets/artwork/13878/2001_167_cropped.jpg and .../13879/2001_168_cropped.jpg).
  - License: "© artist or artist's estate". These are copyrighted reference images, for internal reference only, not for redistribution.
- Illustrator warp preset overview: link only, not downloaded: https://helpx.adobe.com/illustrator/using/reshape-with-envelopes.html
- Clark's race-track table: link only (license unclear): https://meta-synthesis.com/webbook/35_pt/pt_database.php?PT_id=276

Scratch text extractions (pgfplots manual, GPL guide, GoG table of contents) are in /Users/jmp/.claude/jobs/a2df996a/tmp/ as pgfplots-all.txt, gpl.txt and gog-sample.txt.

Could not verify:

- Wilkinson's subsection text (bend, warp, fisheye, inversion, guides under coordinates).
- The PiCCL bottle chart.
- Inkscape LPE parameter names.
- Illustrator brush option names.
- How Plotly carpet interpolates inside cells.
- circos.ca pages (certificate error).
- NGA, MoMA, Met and AIC pages for Denes (403/429). Facts about those works come from search snippets.
