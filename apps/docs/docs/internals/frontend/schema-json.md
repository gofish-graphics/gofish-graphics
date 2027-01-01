---
title: Full JSON Schema
section: JSON Formats
group: Frontend
order: 30
status: draft
---

# Frontend IR — Full JSON Schema

The canonical JSON Schema (Draft 2020-12) for the v0 Frontend IR. This
page is regenerated from
[`packages/gofish-ir/src/frontend/jsonSchema.ts`](https://github.com/gofish-graphics/gofish-graphics/blob/main/packages/gofish-ir/src/frontend/jsonSchema.ts)
by `apps/docs/scripts/sync-ir-schema.mjs`; `pnpm --filter docs
check-ir-schema` runs in CI to catch drift. The published build
artifact lives at `packages/gofish-ir/dist/frontend/v0.json` and at
the public URL `https://gofish.graphics/schema/frontend/v0.json`.

See [Frontend IR (Serialization)](/internals/frontend/serialization)
for the design discussion and [Using the Frontend IR](/internals/frontend/serialization-api)
for the API.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "https://gofish.graphics/schema/frontend/v0.json",
  "title": "GoFish Frontend IR",
  "description": "Source-level chart specification produced by the fluent chart API.",
  "type": "object",
  "required": ["irVersion", "ir", "root"],
  "additionalProperties": false,
  "properties": {
    "irVersion": {
      "const": 0
    },
    "ir": {
      "const": "gofish-frontend"
    },
    "$schema": {
      "type": "string"
    },
    "root": {
      "$ref": "#/$defs/Root"
    },
    "tables": {
      "type": "object",
      "description": "The rows of every chart in the document that has rows of its own, by the id its {type: \"table\", id} data names.",
      "additionalProperties": {
        "type": "array",
        "items": {
          "type": "object"
        }
      }
    }
  },
  "$defs": {
    "Root": {
      "description": "A root holds anything a mark position holds: a chart, a .layer(...) chain, a layer([...]) of charts or marks, or a bare mark.",
      "$ref": "#/$defs/MarkIR"
    },
    "Origin": {
      "type": "object",
      "properties": {
        "name": {
          "type": "string"
        },
        "stack": {
          "type": "string"
        }
      }
    },
    "Meta": {
      "type": "object",
      "description": "Optional inline annotations populated by later passes. v0 emitters leave it absent."
    },
    "DataIR": {
      "oneOf": [
        {
          "type": "object",
          "required": ["type", "id"],
          "properties": {
            "type": {
              "const": "table"
            },
            "id": {
              "type": "string"
            },
            "keys": {
              "type": "object",
              "additionalProperties": {
                "type": "object"
              },
              "description": "The types of the columns that together pick out one row (typed(rows, { keys })), keyed by column name, each a record keyed by trait name ({} for a key with no type). Absent, the keys are not declared; {} declares that no column picks out a row."
            },
            "values": {
              "type": "object",
              "additionalProperties": {
                "type": "object"
              },
              "description": "The column types the rows were typed with (typed(rows, { values })), keyed by column name, each a record keyed by trait name. A value's record may hold its merges, HasMerge: { merge }, one Merge for every key or a record of them by key name, and the column its per names, HasPer: { per }."
            }
          },
          "description": "Rows of the chart's own, by id: they travel beside the IR (a document's tables, or a Python host's Arrow tables), with the column types they were typed with."
        },
        {
          "$ref": "#/$defs/SelectRefIR"
        },
        {
          "type": "array",
          "minItems": 1,
          "items": {
            "allOf": [
              {
                "$ref": "#/$defs/SelectRefIR"
              },
              {
                "required": ["mode"],
                "properties": {
                  "mode": {
                    "const": "all"
                  }
                }
              }
            ]
          },
          "description": "A list of selectAll(...) selections, one after another."
        },
        {
          "type": "object",
          "required": ["type"],
          "properties": {
            "type": {
              "const": "previous-tier"
            }
          },
          "description": "An empty chart() scope, whose rows are the enclosing scope's: inside a .layer(...) chain the immediately preceding tier's marks; in a mark position the rows of the partition it sits in."
        },
        {
          "type": "object",
          "required": ["type", "field"],
          "properties": {
            "type": {
              "const": "domain"
            },
            "field": {
              "type": "string"
            },
            "ticks": {
              "type": "number"
            },
            "sample": {
              "type": "number"
            }
          },
          "description": "domain(field): the values of the scale around the chart, one row each; for a continuous scale, about `ticks` round values, or `sample` evenly spaced ones."
        }
      ]
    },
    "ChartIR": {
      "type": "object",
      "required": ["type", "data", "mark"],
      "properties": {
        "type": {
          "const": "chart"
        },
        "data": {
          "$ref": "#/$defs/DataIR"
        },
        "operators": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/OperatorIR"
          }
        },
        "mark": {
          "$ref": "#/$defs/MarkIR"
        },
        "options": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChartOptions"
            },
            {
              "type": "object",
              "properties": {
                "type": {
                  "enum": ["firstFit", "bestFit"]
                },
                "alternatives": {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/ChartOptions"
                  },
                  "minItems": 1,
                  "description": "The alternatives, in order of preference."
                },
                "by": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "$ref": "#/$defs/FieldAccessor"
                    }
                  ],
                  "description": "Make one decision for each group of rows with the same value of this field."
                }
              },
              "required": ["type", "alternatives"]
            }
          ]
        },
        "zOrder": {
          "$ref": "#/$defs/Number"
        },
        "hidden": {
          "type": "boolean"
        },
        "name": {
          "type": "string",
          "description": "Chart-level name so a sibling Layer relate callback can reference this chart."
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        }
      }
    },
    "LayerChainIR": {
      "type": "object",
      "required": ["type", "tiers"],
      "description": "A chart(...).layer(...) chain: tiers stacked in order, each offered the previous tier's marks as its scope. The first tier is a chart; it sits at the root or in any mark position, where a first tier with previous-tier data binds the rows of the partition it sits in.",
      "properties": {
        "type": {
          "const": "layer-chain"
        },
        "tiers": {
          "type": "array",
          "minItems": 2,
          "prefixItems": [
            {
              "$ref": "#/$defs/ChartIR"
            }
          ],
          "items": {
            "$ref": "#/$defs/MarkIR"
          }
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        }
      }
    },
    "Translate": {
      "description": "Structural pixel translation reapplied by the runtime deserializer.",
      "type": "object",
      "properties": {
        "x": {
          "$ref": "#/$defs/Number"
        },
        "y": {
          "$ref": "#/$defs/Number"
        }
      }
    },
    "FieldAccessor": {
      "description": "Explicit field-accessor form, emitted by field(name). Optionally carries a chained pipeline (ops) — field(\"site\").sort(\"yield\") or field(\"count\").normalize(). Two disjoint slots consume ops: a `by` (grouping key) slot accepts the domain ops (sort/reverse/bin); a value (size/pos) channel slot accepts the aggregate ops (sum/mean/median/count/distinct) and, only on an operator's entry-flagged size channel, normalize.",
      "type": "object",
      "required": ["type", "name"],
      "properties": {
        "type": {
          "const": "field"
        },
        "name": {
          "type": "string"
        },
        "ops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FieldOpIR"
          }
        }
      }
    },
    "DistAccessor": {
      "description": "A distribution, emitted by Dist.normal({ mean, sd }) and the other families. Each parameter is a number, a column name or a field expression, read over each group's rows; ops are the members it is read through (d.density()).",
      "type": "object",
      "required": ["type", "family", "params"],
      "additionalProperties": false,
      "properties": {
        "type": {
          "const": "dist"
        },
        "family": {
          "enum": ["normal", "lognormal", "uniform", "exponential"]
        },
        "params": {
          "type": "object",
          "additionalProperties": {
            "oneOf": [
              {
                "type": "string"
              },
              {
                "$ref": "#/$defs/Number"
              },
              {
                "$ref": "#/$defs/FieldAccessor"
              }
            ]
          }
        },
        "ops": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/FieldOpIR"
          }
        }
      }
    },
    "StructAccessor": {
      "description": "A key built from two fields at once, emitted by struct({ x, y }), with the cells it is binned into (its one op, bin, takes Binning.hex or Binning.voronoi). Valid as a partition's `by` only once binned.",
      "type": "object",
      "required": ["type", "fields"],
      "additionalProperties": false,
      "properties": {
        "type": {
          "const": "struct"
        },
        "fields": {
          "type": "object",
          "required": ["x", "y"],
          "additionalProperties": false,
          "properties": {
            "x": {
              "type": "string"
            },
            "y": {
              "type": "string"
            }
          }
        },
        "ops": {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["op", "partition"],
            "additionalProperties": false,
            "properties": {
              "op": {
                "const": "bin"
              },
              "partition": {
                "$ref": "#/$defs/StructBinning"
              }
            }
          }
        }
      }
    },
    "ChunkKey": {
      "description": "A `by` key that groups consecutive rows, emitted by chunk(size): row i goes to group floor(i / size), a bin over row position. It names no field, so its groups draw no axis or labels.",
      "type": "object",
      "required": ["type", "size"],
      "properties": {
        "type": {
          "const": "chunk"
        },
        "size": {
          "type": "integer",
          "minimum": 1
        }
      }
    },
    "FieldOpIR": {
      "description": "One op in a field(...) pipeline. Mirrors gofish-graphics' FieldOp (ast/fieldExpr.ts) exactly.",
      "oneOf": [
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "sort"
            },
            "by": {
              "type": "string"
            },
            "order": {
              "enum": ["asc", "desc"]
            },
            "values": {
              "type": "array",
              "items": {
                "oneOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/Number"
                  }
                ]
              },
              "description": "Explicit group order (#735), e.g. sort([\"sun\", \"fog\", ...]). Mutually exclusive with by/order. Groups whose key isn't in this list are appended after, in natural sort order."
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "reverse"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "bin"
            },
            "partition": {
              "description": "The partition each value is binned into: a Calendar value (Calendar.month({ every: 3 }) is { kind: month, every: 3 }), Binning.step(size), Binning.thresholds(countOrEdges) or Binning.quantiles(countOrProbabilities), told apart by kind; or a product of Calendar values (a list, [year, month]: one cell where they meet). Absent: about 10 cells. A second bin op splits the cells of the one before it.",
              "oneOf": [
                {
                  "$ref": "#/$defs/Partition"
                },
                {
                  "type": "array",
                  "minItems": 2,
                  "items": {
                    "$ref": "#/$defs/Calendar"
                  }
                }
              ]
            }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "dropNulls"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "normalize"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "sum"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "mean"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "median"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "count"
            }
          }
        },
        {
          "type": "object",
          "required": ["op"],
          "properties": {
            "op": {
              "const": "distinct"
            }
          }
        },
        {
          "type": "object",
          "required": ["op", "fn"],
          "properties": {
            "op": {
              "enum": ["map", "reduce"]
            },
            "fn": {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            },
            "unit": {
              "$ref": "#/$defs/UnitSpecIR"
            }
          },
          "additionalProperties": false
        },
        {
          "type": "object",
          "required": ["op", "name"],
          "properties": {
            "op": {
              "const": "member"
            },
            "name": {
              "type": "string"
            },
            "args": {
              "type": "array"
            }
          },
          "additionalProperties": false
        }
      ]
    },
    "UnitSpecIR": {
      "description": "The unit option of map or reduce: a unit's name, a unit's wire traits ({ HasUnit }), or a record that mirrors the result's shape.",
      "oneOf": [
        {
          "type": "string"
        },
        {
          "type": "object",
          "required": ["HasUnit"]
        },
        {
          "type": "object",
          "not": {
            "required": ["HasUnit"]
          },
          "additionalProperties": {
            "$ref": "#/$defs/UnitSpecIR"
          }
        }
      ]
    },
    "ChoiceMarkIR": {
      "description": "A choice among marks: the alternatives, in order of preference. A firstFit draws the first whose layout fits its size with no two labels overlapping, and a bestFit the one that costs the least.",
      "type": "object",
      "properties": {
        "type": {
          "enum": ["firstFit", "bestFit"]
        },
        "alternatives": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MarkIR"
          },
          "minItems": 1,
          "description": "The alternatives, in order of preference."
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            }
          ],
          "description": "Make one decision for each group of rows with the same value of this field."
        }
      },
      "required": ["type", "alternatives"],
      "additionalProperties": false
    },
    "MarkIR": {
      "oneOf": [
        {
          "$ref": "#/$defs/ChoiceMarkIR"
        },
        {
          "$ref": "#/$defs/LeafMarkIR"
        },
        {
          "$ref": "#/$defs/CombinatorMarkIR"
        },
        {
          "$ref": "#/$defs/RefMarkIR"
        },
        {
          "$ref": "#/$defs/OffsetMarkIR"
        },
        {
          "$ref": "#/$defs/CutMarkIR"
        },
        {
          "$ref": "#/$defs/ChartIR"
        },
        {
          "$ref": "#/$defs/LayerChainIR"
        }
      ],
      "description": "What a mark position holds, and what a root holds. Besides the mark kinds, a whole chart or a .layer(...) chain may sit where a mark does, as in JS (.mark(chart(...)), layer([rect(...), chart(...)])). A layer of charts is the layer combinator mark with chart children."
    },
    "OffsetMarkIR": {
      "description": "Shift a single child by (x, y) render-pixels without moving the bounds it advertises to its parent. Maps to the public `offset` operator.",
      "type": "object",
      "required": ["type", "children"],
      "properties": {
        "type": {
          "const": "offset"
        },
        "x": {
          "$ref": "#/$defs/Number"
        },
        "y": {
          "$ref": "#/$defs/Number"
        },
        "children": {
          "type": "array",
          "minItems": 1,
          "maxItems": 1,
          "items": {
            "$ref": "#/$defs/MarkIR"
          }
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        }
      }
    },
    "CutMarkIR": {
      "description": "Slice a single `source` mark into N clipped sub-shapes along `dir`. As a chart `.mark(...)` spec it deserializes to the expand-mark form; as a combinator child it expands in place into its N slice nodes. `size` is a field-name string (expand form) or an array of absolute-pixel numbers / datum() flex-weight wrappers; omitted means equal slices.",
      "type": "object",
      "required": ["type", "source", "dir"],
      "properties": {
        "type": {
          "const": "cut"
        },
        "source": {
          "$ref": "#/$defs/MarkIR"
        },
        "dir": {
          "enum": ["x", "y"]
        },
        "size": {
          "$ref": "#/$defs/CutSize"
        },
        "inset": {
          "$ref": "#/$defs/Number"
        },
        "name": {
          "type": "string"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        }
      }
    },
    "CutSize": {
      "description": "cut slice extents: a field-name string (expand-mark form) or an array of raw numbers (absolute source pixels) and datum() wrappers (relative flex weights).",
      "oneOf": [
        {
          "type": "string"
        },
        {
          "type": "array",
          "items": {
            "oneOf": [
              {
                "$ref": "#/$defs/Number"
              },
              {
                "$ref": "#/$defs/DatumValue"
              }
            ]
          }
        }
      ]
    },
    "CombinatorMarkIR": {
      "type": "object",
      "required": ["type", "__combinator", "children"],
      "properties": {
        "type": {
          "enum": [
            "spread",
            "stack",
            "scatter",
            "group",
            "table",
            "layer",
            "enclose",
            "position",
            "arrow",
            "line",
            "ribbon",
            "tile",
            "union",
            "intersect",
            "subtract",
            "exclude",
            "atop"
          ]
        },
        "__combinator": {
          "const": true
        },
        "options": {
          "type": "object"
        },
        "children": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/MarkIR"
          }
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "RefMarkIR": {
      "type": "object",
      "required": ["type", "selection"],
      "properties": {
        "type": {
          "const": "ref"
        },
        "selection": {
          "oneOf": [
            {
              "type": "string"
            },
            {
              "type": "array",
              "items": {
                "oneOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/Number"
                  }
                ]
              }
            }
          ]
        },
        "scope": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "LabelIR": {
      "oneOf": [
        {
          "type": "boolean"
        },
        {
          "type": "array",
          "items": {
            "type": "object",
            "required": ["accessor"],
            "properties": {
              "accessor": {
                "oneOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/FieldAccessor"
                  }
                ]
              },
              "placement": {
                "anyOf": [
                  {
                    "anyOf": [
                      {
                        "type": "string"
                      },
                      {
                        "$ref": "#/$defs/Placement"
                      }
                    ]
                  },
                  {
                    "type": "object",
                    "properties": {
                      "type": {
                        "enum": ["firstFit", "bestFit"]
                      },
                      "alternatives": {
                        "type": "array",
                        "items": {
                          "anyOf": [
                            {
                              "type": "string"
                            },
                            {
                              "$ref": "#/$defs/Placement"
                            }
                          ]
                        },
                        "minItems": 1,
                        "description": "The alternatives, in order of preference."
                      },
                      "by": {
                        "anyOf": [
                          {
                            "type": "string"
                          },
                          {
                            "$ref": "#/$defs/FieldAccessor"
                          }
                        ],
                        "description": "Make one decision for each group of rows with the same value of this field."
                      }
                    },
                    "required": ["type", "alternatives"]
                  }
                ],
                "description": "Where the label goes: a position string, one spot by the mark's box (\"center\", \"outset\", \"outset-top\", \"inset-bottom-start\", ...), or a Placement strategy, which reads the mark's outline and tries spots in order (Placement.around(), Placement.along({at}), Placement.start(), Placement.end(), Placement.interior()). The labels of one .label() call that a Placement strategy places take, in data order, their first spot that covers no labeled mark, no label already placed and no node in `avoiding`; a label with no free spot is hidden. Omitted, by the mark: Placement.around() for a dot, Placement.end() for an arrow; for a line, a band or a polygon, by the outline it draws, Placement.end() for an open path, Placement.interior() for a filled region and Placement.around() for one with no fill; and \"outset\" for anything else. In a polar or other curved coordinate space a Placement strategy is an error, and the default is \"outset\". A firstFit or bestFit value is one choice for all the labels of the call, or one for each group with `by`."
              },
              "avoiding": {
                "$ref": "#/$defs/NodeSelectionIR",
                "description": "Nodes a Placement label keeps off, beside the labeled marks and the other labels: a list of nodes or refs, or a `selectAll(name)` selection. A position string ignores it."
              },
              "halo": {
                "type": "object",
                "properties": {
                  "color": {
                    "type": "string",
                    "description": "The outline's color.",
                    "default": "white"
                  },
                  "width": {
                    "type": "number",
                    "minimum": 0,
                    "description": "The outline's width in pixels.",
                    "default": 3
                  }
                },
                "description": "An outline drawn behind the glyphs, so a line under the label does not run through the text. An empty object draws the default halo."
              },
              "background": {
                "type": "object",
                "properties": {
                  "fill": {
                    "type": "string",
                    "description": "The box's fill.",
                    "default": "white"
                  },
                  "padding": {
                    "anyOf": [
                      {
                        "type": "number",
                        "minimum": 0
                      },
                      {
                        "type": "array",
                        "minItems": 2,
                        "maxItems": 2,
                        "prefixItems": [
                          {
                            "type": "number",
                            "minimum": 0
                          },
                          {
                            "type": "number",
                            "minimum": 0
                          }
                        ]
                      }
                    ],
                    "description": "Pixels between the text and the box's edge: one number for both axes, or [x, y].",
                    "default": [2, 1]
                  }
                },
                "description": "A filled box drawn behind the text. An empty object draws the default box. A Placement label counts the box as part of the label when it looks for a free spot."
              },
              "font": {
                "anyOf": [
                  {
                    "$ref": "#/$defs/UnitValue"
                  },
                  {
                    "$ref": "#/$defs/FontSpec"
                  }
                ],
                "description": "The label's font: a text style (TextStyle(\"title\")), or a literal font ({ size: 14, weight: 600 }) filled in field by field from the label's own text style. Omitted, TextStyle(\"dataLabel\")."
              },
              "color": {
                "anyOf": [
                  {
                    "type": "string"
                  },
                  {
                    "$ref": "#/$defs/UnitValue"
                  }
                ],
                "description": "Label color: a color, or a role (Tone(\"ink\")), drawn with the color its scopes give it. Omitted, it is chosen to contrast with the mark."
              },
              "offset": {
                "$ref": "#/$defs/Number",
                "description": "Pixels between the mark and the label. At a position string it is the distance from the shape's edge, 6 when omitted. A Placement strategy's own `offset` overrides it; omitted in both, a Placement label is 3 pixels from the outline (4 for Placement.start and Placement.end)."
              },
              "rotate": {
                "$ref": "#/$defs/Number",
                "description": "Rotation in degrees, clockwise on screen."
              }
            }
          }
        }
      ]
    },
    "Number": {
      "description": "A number. JSON has no Infinity, so +/-Infinity travel as the tagged object { \"$numberDouble\": \"Infinity\" | \"-Infinity\" } (MongoDB Extended JSON). A tagged \"NaN\" is not a valid number here.",
      "oneOf": [
        {
          "type": "number"
        },
        {
          "type": "object",
          "required": ["$numberDouble"],
          "additionalProperties": false,
          "properties": {
            "$numberDouble": {
              "enum": ["Infinity", "-Infinity"]
            }
          }
        }
      ]
    },
    "NodeSelectionIR": {
      "description": "Nodes named inside an option (`enclose`'s `avoiding`): a list of refs, or every node of a named layer (selectAll).",
      "oneOf": [
        {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RefMarkIR"
          }
        },
        {
          "allOf": [
            {
              "$ref": "#/$defs/SelectRefIR"
            },
            {
              "required": ["mode"],
              "properties": {
                "mode": {
                  "const": "all"
                }
              }
            }
          ]
        }
      ]
    },
    "SelectRefIR": {
      "description": "A reference to the nodes of a named layer: ref(name) (mode \"one\" or absent) or selectAll(name) (mode \"all\"). A selectAll may have a path, which steps into each of its nodes by a name inside it or a position.",
      "type": "object",
      "required": ["type", "layer"],
      "additionalProperties": false,
      "properties": {
        "type": {
          "const": "select"
        },
        "layer": {
          "oneOf": [
            {
              "type": "string"
            },
            {
              "description": "A Python create_name(...) token.",
              "type": "object",
              "required": ["__gofish_token", "__tag"],
              "additionalProperties": false,
              "properties": {
                "__gofish_token": {
                  "type": "string"
                },
                "__tag": {
                  "type": "string"
                }
              }
            }
          ]
        },
        "path": {
          "type": "array",
          "items": {
            "anyOf": [
              {
                "type": "string"
              },
              {
                "type": "integer"
              }
            ]
          }
        },
        "mode": {
          "enum": ["one", "all"]
        }
      },
      "dependentSchemas": {
        "path": {
          "required": ["mode"],
          "properties": {
            "mode": {
              "const": "all"
            }
          }
        }
      }
    },
    "RelateIR": {
      "description": "A .relate() call: a binding form with a fresh scope id, which every operand it hands out carries, and the clauses its callback returned.",
      "type": "object",
      "required": ["scope", "clauses"],
      "additionalProperties": false,
      "properties": {
        "scope": {
          "type": "string"
        },
        "clauses": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateClauseIR"
          }
        }
      }
    },
    "RelateClauseIR": {
      "description": "One clause of a .relate() callback: a constraint over operands (carries refs), or a mark that draws, whose children may hold operands of this call or of an enclosing one.",
      "oneOf": [
        {
          "$ref": "#/$defs/ConstraintIR"
        },
        {
          "$ref": "#/$defs/MarkIR"
        }
      ]
    },
    "RelateOperandIR": {
      "description": "A .relate() operand: a ref by name that carries the id of the .relate() call that bound it.",
      "allOf": [
        {
          "$ref": "#/$defs/RefMarkIR"
        },
        {
          "required": ["scope"],
          "properties": {
            "selection": {
              "type": "string"
            }
          }
        }
      ]
    },
    "ChannelValue": {
      "description": "Right-hand side of a channel slot. Bare primitives for the shorthand path; tagged objects for the explicit field/datum/literal constructors and Python-bridge sentinels.",
      "oneOf": [
        {
          "type": "string"
        },
        {
          "$ref": "#/$defs/Number"
        },
        {
          "type": "boolean"
        },
        {
          "type": "null"
        },
        {
          "$ref": "#/$defs/FieldAccessor"
        },
        {
          "$ref": "#/$defs/DistAccessor"
        },
        {
          "type": "object",
          "required": ["type", "value"],
          "properties": {
            "type": {
              "const": "literal"
            },
            "value": {}
          }
        },
        {
          "$ref": "#/$defs/DatumValue"
        },
        {
          "$ref": "#/$defs/UnitValue"
        },
        {
          "$ref": "#/$defs/BridgeLambdaSentinel"
        }
      ]
    },
    "UnitValue": {
      "description": "A value of a unit written by hand, the unit called with a value (Tone(\"muted\"), USD(1200)): it maps through the scale of its unit. unit is the unit's type, as a column type's wire record writes it.",
      "type": "object",
      "required": ["type", "unit", "value"],
      "additionalProperties": false,
      "properties": {
        "type": {
          "const": "unitValue"
        },
        "unit": {
          "type": "object"
        },
        "value": {
          "type": ["string", "number"]
        }
      }
    },
    "DatumValue": {
      "description": "A data value, emitted by datum(v): it maps through the scale of the slot it is in. A channel value, a cut slice weight, or a Constraint.position coordinate.",
      "type": "object",
      "required": ["type", "datum"],
      "properties": {
        "type": {
          "const": "datum"
        },
        "datum": {},
        "offset": {
          "$ref": "#/$defs/Number",
          "description": "Pixel offset applied after the datum maps through its scale (datum(v) + px)."
        },
        "colorOps": {
          "type": "array",
          "description": "Color transforms applied in order after the datum maps through its color scale (datum(v).lighten(t)).",
          "items": {
            "type": "object",
            "required": ["op", "amount"],
            "properties": {
              "op": {
                "enum": ["lighten", "darken"]
              },
              "amount": {
                "$ref": "#/$defs/Number"
              }
            }
          }
        }
      }
    },
    "BridgeLambdaSentinel": {
      "description": "Python-bridge handle for a Python function: JS calls it through the bridge by this lambda id.",
      "type": "object",
      "required": ["__gofish_lambda"],
      "properties": {
        "__gofish_lambda": {
          "type": "string"
        }
      }
    },
    "DeriveOperator": {
      "description": "Transforms the data with a function, `derive(fn)`. A function does not serialize: the IR carries a Python bridge handle in its place.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "derive"
        },
        "lambdaId": {
          "type": "string",
          "description": "Python-bridge handle for the remote callable."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "ResolveOperator": {
      "description": "Dereference reference columns into the drawn nodes they name (`resolve(cols, { from, key? })`).",
      "type": "object",
      "required": ["type", "cols", "from"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "resolve"
        },
        "cols": {
          "type": "array",
          "items": {
            "type": "string"
          },
          "description": "Local columns holding references to resolve in place."
        },
        "from": {
          "$ref": "#/$defs/SelectRefIR",
          "description": "The `selectAll(name)` of a prior layer whose nodes the columns are matched against, with or without a path (`selectAll(name).out`)."
        },
        "key": {
          "type": "string",
          "description": "Explicit match field; defaults to the producing operator's `by`."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "JoinOperator": {
      "description": "One-to-many equi-join of the incoming rows against an inlined `right` table on an `on` key.",
      "type": "object",
      "required": ["type", "on", "right"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "join"
        },
        "on": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "object",
              "additionalProperties": {
                "type": "string"
              }
            }
          ],
          "description": "The key the rows are matched on: a field both the incoming rows and `right` have, or one `{ left: right }` pair, the incoming rows' field and the `right` table's."
        },
        "right": {
          "type": "array",
          "items": {
            "type": "object",
            "additionalProperties": {}
          },
          "description": "The right-hand table, inlined as JSON rows."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "FilterOperator": {
      "description": "Keep the rows a field predicate accepts (`filter(field(name).between(lo, hi, { closed }))`). A filter over a hand-written predicate has no wire form and serializes as an opaque `derive`.",
      "type": "object",
      "required": ["type", "predicate"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "filter"
        },
        "predicate": {
          "$ref": "#/$defs/FieldPredicate",
          "description": "The field predicate `field(name).between(lo, hi, { closed })` builds: `{ field, between: [lo, hi], closed? }`."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "SpreadOperator": {
      "description": "Arrange children along `dir` with spacing, aligning them on the cross axis.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "spread"
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/ChunkKey"
            }
          ],
          "description": "Field to partition rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
        },
        "dir": {
          "type": "string",
          "description": "Axis to spread along: x, y, or an axis name the enclosing coordinate space declares (polar theta/r, geo lon/lat)."
        },
        "spacing": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "$ref": "#/$defs/Length"
            },
            {
              "$ref": "#/$defs/Spacing"
            }
          ],
          "description": "How far apart neighbors are, made by a call in the Spacing family: `Spacing.box(gap)`, a gap between facing edges, or `Spacing.pitch(distance, { at })`, a fixed distance between the same point on each child. A bare amount is `Spacing.box(amount)`: pixels, `percent(n)`, n percent of the spread's room, `fr(k)`, k shares of its scope, so the gaps are flexible, or `atLeast(n)`, a loose gap of n pixels or more.",
          "default": 8
        },
        "slack": {
          "$ref": "#/$defs/Slack",
          "description": "Where the room a row does not need goes, made by a call in the Slack family: Slack.start() leaves it after the last child, Slack.center() puts half on each side, Slack.end() puts it before the first child, and Slack.even() shares it among the loose gaps.",
          "default": "start"
        },
        "wrap": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "object",
              "properties": {
                "w": {
                  "type": "number",
                  "exclusiveMinimum": 0,
                  "description": "The most a row may take, in pixels."
                }
              },
              "required": ["w"]
            },
            {
              "type": "object",
              "properties": {
                "cols": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "How many go in each row but the last."
                }
              },
              "required": ["cols"]
            }
          ],
          "description": "Start a new row between the children where that is best, by the `minimize` of the chart or layer around it. `{ w }` also limits how wide a row may be, and `{ cols }` puts that many in each row instead."
        },
        "alignment": {
          "type": "string",
          "description": "Cross-axis alignment (\"start\" | \"middle\" | \"end\" | \"baseline\").",
          "default": "baseline"
        },
        "reverse": {
          "type": "boolean",
          "description": "Reverse the children's order along dir.",
          "default": false
        },
        "glue": {
          "type": "boolean",
          "description": "Stack semantics: children glued, sizes sum; spacing forced to 0.",
          "default": false
        },
        "baseline": {
          "$ref": "#/$defs/Baseline",
          "description": "Where the spread puts its own 0, the point its parent lines up, made by a call in the Baseline family: Baseline.start() (its first child's start), Baseline.end() (its last child's end), Baseline.middle() (halfway, gaps included) or Baseline.at(part, point) (a point on one child). Omitted, its 0 is its start. Baseline.wiggle() is for stack only, and an error here. It only places the spread, which draws no data axis along `dir`."
        },
        "axes": {
          "$ref": "#/$defs/AxesOptions"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y (top where y reads top-down, bottom where it grows upward) of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width of this operator's box: pixels, or a field name sizing it from data. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height of this operator's box: pixels, or a field name sizing it from data. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "size": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Per-entry stack-axis extent (field/datum-sized children); a field(...).normalize() accessor makes it a space-filling spine."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "StackOperator": {
      "description": "Add the children's data amounts along `dir`: each part starts where the one before it ends, in one data space. Every part needs a data size along `dir`; parts sized in pixels or by their content are laid out with `spread({ spacing: 0 })` instead.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "stack"
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/ChunkKey"
            }
          ],
          "description": "Field to partition rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
        },
        "dir": {
          "type": "string",
          "description": "Axis to stack along: x, y, or an axis name the enclosing coordinate space declares (polar theta/r, geo lon/lat)."
        },
        "alignment": {
          "type": "string",
          "description": "Cross-axis alignment (\"start\" | \"middle\" | \"end\" | \"baseline\").",
          "default": "baseline"
        },
        "reverse": {
          "type": "boolean",
          "description": "Reverse the children's order along dir.",
          "default": false
        },
        "baseline": {
          "$ref": "#/$defs/Baseline",
          "description": "Where the stack puts its own 0, the point its parent lines up: Baseline.start() (the first part's tail), Baseline.end() (the last part's head), Baseline.middle() (halfway between), Baseline.wiggle() (a streamgraph's baseline) or Baseline.at(part, point) (a point on one part). With Trait.diverging() on the `by` column's unit the default is that column's midpoint, and an explicit baseline is an error.",
          "default": {
            "kind": "start"
          }
        },
        "axes": {
          "$ref": "#/$defs/AxesOptions"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y (top where y reads top-down, bottom where it grows upward) of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width of this operator's box: pixels, or a field name sizing it from data. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height of this operator's box: pixels, or a field name sizing it from data. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "size": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Per-entry stack-axis extent (field/datum-sized children); a field(...).normalize() accessor makes it a space-filling spine."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "GroupOperator": {
      "description": "Partition rows by `by` into one `layer` of the groups, overlaid, and aligned on both axes by `alignment`. Its box takes spread's `x`, `y`, `w` and `h`.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "group"
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/ChunkKey"
            }
          ],
          "description": "Field to group rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
        },
        "alignment": {
          "type": "object",
          "properties": {
            "x": {
              "enum": ["start", "middle", "end", "baseline"]
            },
            "y": {
              "enum": ["start", "middle", "end", "baseline"]
            }
          },
          "description": "Aligns the children on both axes, one anchor per axis (\"start\" | \"middle\" | \"end\" | \"baseline\"), as `Constraint.align({ x, y }, children)` does in a `.relate()`. An omitted axis leaves each child at its own origin there."
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y (top where y reads top-down, bottom where it grows upward) of this operator's box, in the parent's space (pixels). Omitted, the parent places it."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width of this operator's box: pixels, or a field name sizing it from data. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height of this operator's box: pixels, or a field name sizing it from data. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "ScatterOperator": {
      "description": "Position each child at an explicit (x, y) point or [min, max] span in data space.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "scatter"
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/ChunkKey"
            }
          ],
          "description": "Field to partition rows by; also accepts a field(...) accessor carrying domain ops (sort/reverse/bin), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Point position, x."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Point position, y."
        },
        "xMin": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Range form: left/bottom edge, x."
        },
        "xMax": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Range form: right/top edge, x."
        },
        "yMin": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Range form: left/bottom edge, y."
        },
        "yMax": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Range form: right/top edge, y."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Placement by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). A bare value or {center} is the point, {min, max} the span. Under Coord.ternary(), a point is written in all of a, b and c, and divided by their sum."
        },
        "alignment": {
          "type": "string",
          "description": "Cross-axis alignment for the axis without an explicit position.",
          "default": "baseline"
        },
        "overlap": {
          "$ref": "#/$defs/Overlap",
          "description": "How children keep clear of each other on the axis no field places, made by a call in the Overlap family. Overlap.separate({padding}) is a beeswarm: each dot moves to the free spot nearest the alignment line, so the counts set the width. Overlap.noise({randomness, smoothing, padding, seed}) spreads the dots inside an outline that follows how many dots share each part of the data axis: each dot adds a small bell-shaped bump, and the outline is the sum of the bumps. randomness is \"blue\" (default), \"quasi\" or \"uniform\". smoothing is the bandwidth of each bell in data units, 0 or more (default 0: no smoothing beyond the size of the dots), Infinity for a flat band, or \"silverman\" to compute it from the data. Overlap.sina() is noise with smoothing \"silverman\" (a violin outline), and Overlap.jitter() is noise with randomness \"uniform\" and smoothing Infinity (classic jitter); both make kind \"noise\". Both kinds grow from the `alignment` line: \"middle\" both ways, \"start\"/\"baseline\" to the positive side, \"end\" to the negative side. Omit it and every child sits on the line. Strategies move only the free axis. Linear coordinate spaces only."
        },
        "axes": {
          "$ref": "#/$defs/AxesOptions"
        },
        "w": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Fixed cross-axis extent, or a field name sizing this operator's own box from data."
        },
        "h": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Fixed cross-axis extent, or a field name sizing this operator's own box from data."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "TableOperator": {
      "description": "Arrange cells in a `numCols`-wide grid (or a `{x, y}` keyed grid via `by`).",
      "type": "object",
      "required": ["type", "by"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "table"
        },
        "by": {
          "type": "object",
          "properties": {
            "x": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/FieldAccessor"
                },
                {
                  "$ref": "#/$defs/ChunkKey"
                }
              ]
            },
            "y": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/FieldAccessor"
                },
                {
                  "$ref": "#/$defs/ChunkKey"
                }
              ]
            }
          },
          "required": ["x", "y"],
          "description": "The column key (x) and the row key (y), both required. Each takes what spread's `by` takes: a field name, a field(...) key (sorted, binned, a chain or product of bins, a part of a cycle), or chunk(size). A binned key's columns or rows are its cells, empty ones included. Each cell of the table holds the rows in both its column and its row."
        },
        "spacing": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/Length"
            },
            {
              "type": "array",
              "minItems": 2,
              "maxItems": 2,
              "prefixItems": [
                {
                  "anyOf": [
                    {
                      "$ref": "#/$defs/Number"
                    },
                    {
                      "$ref": "#/$defs/Length"
                    }
                  ]
                },
                {
                  "anyOf": [
                    {
                      "$ref": "#/$defs/Number"
                    },
                    {
                      "$ref": "#/$defs/Length"
                    }
                  ]
                }
              ]
            }
          ],
          "description": "Cell gap: a single number for both axes, or [x, y]. Each is pixels, `percent(n)`, n percent of the table's room on its axis, or `fr(k)`, k shares of its scope.",
          "default": 0
        },
        "numCols": {
          "$ref": "#/$defs/Number",
          "description": "Explicit column count (falls back to the number of distinct column keys)."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "LogOperator": {
      "description": "Debug pass-through: logs each row (optionally under `prefix`) and forwards it unchanged.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "log"
        },
        "prefix": {
          "type": "string",
          "description": "Console prefix string."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "TileOperator": {
      "description": "d3-hierarchy treemap layout over the flow's rows, fare/weight-proportional.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "tile"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge of the box the operator tiles into, in the parent's space (pixels). Omitted, the parent places it."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y (top where y reads top-down, bottom where it grows upward) of the box the operator tiles into, in the parent's space (pixels). Omitted, the parent places it."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width of the box the operator tiles into; a number is pixels, a data-driven value scales through the layout. Omitted, the operator fills the slot its parent allots. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height of the box the operator tiles into; a number is pixels, a data-driven value scales through the layout. Omitted, the operator fills the slot its parent allots. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "The box the operator tiles into, by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/ChunkKey"
            }
          ],
          "description": "Field to partition rows by (like spread/group); also accepts a field(...) accessor carrying domain ops (sort/reverse/bin/dropNulls), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
        },
        "spacing": {
          "$ref": "#/$defs/Number",
          "description": "Gap between sibling tiles, in pixels.",
          "default": 0
        },
        "padding": {
          "$ref": "#/$defs/Number",
          "description": "Inset around the outer edge of the tiled box, in pixels.",
          "default": 0
        },
        "round": {
          "type": "boolean",
          "description": "Round pixel positions and sizes. Applies to the rectangular tilings; Tiling.voronoi cells are not rounded.",
          "default": true
        },
        "tiling": {
          "$ref": "#/$defs/Tiling",
          "description": "The tiling strategy, made by a call in the Tiling family: Tiling.squarify({ ratio? }), Tiling.slice(), Tiling.dice(), Tiling.binary(), or Tiling.voronoi({ seed? }). The first four are d3-hierarchy's tiling methods and need a rectangular region: inside a Voronoi cell or an oval they are an error. Tiling.voronoi tiles any convex region, so it can sit inside a Voronoi cell.",
          "default": {
            "kind": "squarify"
          }
        },
        "sort": {
          "enum": ["asc", "desc", "none"],
          "description": "Sort leaves by weight before layout.",
          "default": "desc"
        },
        "size": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Per-leaf weight driving tile area (entry-flagged per split entry); a field name aggregates (sums by default) per group."
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "PackOperator": {
      "description": "Circle packing: place the flow's groups (or rows) so their enclosing circles touch without overlapping, with d3's front-chain algorithm. Children keep their pixel size; the pack does not fit itself to the available space yet (#967).",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "pack"
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/ChunkKey"
            }
          ],
          "description": "Field to partition rows by (like spread/scatter); also accepts a field(...) accessor carrying domain ops (sort/reverse/bin/dropNulls), or chunk(size) to group consecutive rows. Without `by`, each row is its own group."
        },
        "spacing": {
          "type": "number",
          "minimum": 0,
          "description": "Gap between sibling circles, in pixels: each child's enclosing circle is packed as if its radius were `spacing / 2` larger.",
          "default": 0
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "PartitionOperator": {
      "description": "Divide the space into the cells of a binned key, and give each group its cell. Each cell sits at its true place on one continuous scale, so a cell's width follows its width in data, and an empty cell keeps its place. A mark with no size of its own fills its cell, and a mark with a size of its own is centered in it.",
      "type": "object",
      "required": ["type", "by"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "partition"
        },
        "by": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "$ref": "#/$defs/FieldAccessor"
            },
            {
              "$ref": "#/$defs/StructAccessor"
            },
            {
              "$ref": "#/$defs/DistAccessor"
            }
          ],
          "description": "A key that has a region: a binned field whose cells lie on the line, whose cells divide the axis `dir`: field(x).bin(p) with p Binning.step(size), Binning.thresholds(countOrEdges), Binning.quantiles(countOrProbabilities), or a Calendar level that is a part of nothing (Calendar.year, Calendar.week); a product that starts with one, field(x).bin([Calendar.year, Calendar.month]); or a chain that starts with one, field(x).bin(Calendar.year).bin(Calendar.month); or the name of a column typed Cell(p) (typed), which is already binned by p. A part of a cycle (field(x).bin(Calendar.month), the month of the year) has no one region on the time line and is an error. Or one binned field per axis, { x: field(a).bin(p), y: field(b).bin(q) }, whose cells divide both axes into rectangles; this is the partition on x, then the partition on y, and it is written as those two partitions. Or two fields binned together, struct({ x: a, y: b }).bin(Binning.hex({ radius })) or .bin(Binning.voronoi({ seeds })), whose cells are polygons over both axes. Or a distribution binned into cells, with p Binning.step, Binning.thresholds or Binning.quantiles: d.bin(p) with d a Dist family, or field(x).bin(p) where the column holds a distribution (after derive(kde(x))). Its cells are those of p over the interval its density is drawn over, Binning.quantiles(n) at its own quantiles; each cell's group holds every row, and the distribution in it is the whole one restricted to the cell (field(x).density(), d.density()). In a cell of a field's line, a ribbon or line through the rows over the field is the whole group's restricted to the cell too, so the cells of one curve meet. A field that is neither binned nor typed Cell(p), or a struct with no bin, has no region and is an error."
        },
        "dir": {
          "type": "string",
          "description": "Axis to divide: x, y, or an axis name the enclosing coordinate space declares (polar theta/r). Required with a single key, and not allowed with a key per axis."
        },
        "alignment": {
          "type": "string",
          "description": "Alignment of the children on the other axis (\"start\" | \"middle\" | \"end\" | \"baseline\"). Applies only where nothing gives the children a cell on that axis: inside a cell of another partition, each child is placed in that cell. Not allowed with a key per axis.",
          "default": "baseline"
        },
        "axes": {
          "$ref": "#/$defs/AxesOptions"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        },
        "origin": {
          "$ref": "#/$defs/Origin"
        },
        "meta": {
          "$ref": "#/$defs/Meta"
        },
        "debug": {
          "type": "boolean"
        }
      }
    },
    "OperatorIR": {
      "description": "A pipeline operator — a discriminated union, one member per operator type, plus each leaf mark that may stand as a flow step. See validate.ts and schema.ts for the same field shapes.",
      "oneOf": [
        {
          "$ref": "#/$defs/DeriveOperator"
        },
        {
          "$ref": "#/$defs/ResolveOperator"
        },
        {
          "$ref": "#/$defs/JoinOperator"
        },
        {
          "$ref": "#/$defs/FilterOperator"
        },
        {
          "$ref": "#/$defs/SpreadOperator"
        },
        {
          "$ref": "#/$defs/StackOperator"
        },
        {
          "$ref": "#/$defs/GroupOperator"
        },
        {
          "$ref": "#/$defs/ScatterOperator"
        },
        {
          "$ref": "#/$defs/TableOperator"
        },
        {
          "$ref": "#/$defs/LogOperator"
        },
        {
          "$ref": "#/$defs/TileOperator"
        },
        {
          "$ref": "#/$defs/PackOperator"
        },
        {
          "$ref": "#/$defs/PartitionOperator"
        },
        {
          "$ref": "#/$defs/EncloseMark"
        }
      ]
    },
    "AlignConstraint": {
      "description": "Align the refs on one or both axes.",
      "type": "object",
      "required": ["type", "refs", "options"],
      "properties": {
        "type": {
          "const": "align"
        },
        "options": {
          "type": "object",
          "properties": {
            "x": {
              "anyOf": [
                {
                  "enum": ["start", "middle", "end", "baseline", "span", "size"]
                },
                {
                  "type": "array",
                  "items": {
                    "enum": ["start", "middle", "end", "baseline"]
                  }
                }
              ],
              "description": "How the refs line up on x: an anchor (\"start\", \"middle\", \"end\", \"baseline\") shared by every ref, \"span\" (the target takes the source's position and size) or \"size\" (its size only), or a list of anchors, one per ref. Omitted, x is left as it is."
            },
            "y": {
              "anyOf": [
                {
                  "enum": ["start", "middle", "end", "baseline", "span", "size"]
                },
                {
                  "type": "array",
                  "items": {
                    "enum": ["start", "middle", "end", "baseline"]
                  }
                }
              ],
              "description": "How the refs line up on y: an anchor (\"start\", \"middle\", \"end\", \"baseline\") shared by every ref, \"span\" (the target takes the source's position and size) or \"size\" (its size only), or a list of anchors, one per ref. Omitted, y is left as it is."
            }
          },
          "anyOf": [
            {
              "required": ["x"]
            },
            {
              "required": ["y"]
            }
          ]
        },
        "refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateOperandIR"
          }
        }
      }
    },
    "DistributeConstraint": {
      "description": "Lay the refs out one after another along `dir`.",
      "type": "object",
      "required": ["type", "refs", "options"],
      "properties": {
        "type": {
          "const": "distribute"
        },
        "options": {
          "type": "object",
          "properties": {
            "dir": {
              "enum": ["x", "y"],
              "description": "The axis to lay the refs out along."
            },
            "spacing": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/Length"
                },
                {
                  "$ref": "#/$defs/Spacing"
                }
              ],
              "description": "How far apart neighbors are, made by a call in the Spacing family: `Spacing.box(gap)`, a gap between facing edges, or `Spacing.pitch(distance, { at })`, a fixed distance between the same point on each ref. A bare amount is `Spacing.box(amount)`: pixels, `percent(n)` of the layer's room, or `fr(k)` shares of its scope. With `glue`, it is 0.",
              "default": 8
            },
            "order": {
              "enum": ["forward", "reverse"],
              "description": "The order the refs are laid out in.",
              "default": "forward"
            },
            "glue": {
              "type": "boolean",
              "description": "Stack semantics: the refs are data amounts, added along `dir` in one data space, each placed where the one before it ends. Every ref needs a data size along `dir`.",
              "default": false
            }
          },
          "required": ["dir"]
        },
        "refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateOperandIR"
          }
        }
      }
    },
    "PositionConstraint": {
      "description": "Place the refs at an x and/or y coordinate.",
      "type": "object",
      "required": ["type", "refs", "options"],
      "properties": {
        "type": {
          "const": "position"
        },
        "options": {
          "type": "object",
          "properties": {
            "x": {
              "anyOf": [
                {
                  "anyOf": [
                    {
                      "$ref": "#/$defs/Number"
                    },
                    {
                      "$ref": "#/$defs/DatumValue"
                    }
                  ]
                },
                {
                  "type": "array",
                  "minItems": 2,
                  "maxItems": 2,
                  "prefixItems": [
                    {
                      "anyOf": [
                        {
                          "$ref": "#/$defs/Number"
                        },
                        {
                          "$ref": "#/$defs/DatumValue"
                        }
                      ]
                    },
                    {
                      "anyOf": [
                        {
                          "$ref": "#/$defs/Number"
                        },
                        {
                          "$ref": "#/$defs/DatumValue"
                        }
                      ]
                    }
                  ]
                }
              ],
              "description": "A pixel or `datum(v)` coordinate on x, or an interval `[lo, hi]` of them. Only a datum feeds the scale the layer infers."
            },
            "y": {
              "anyOf": [
                {
                  "anyOf": [
                    {
                      "$ref": "#/$defs/Number"
                    },
                    {
                      "$ref": "#/$defs/DatumValue"
                    }
                  ]
                },
                {
                  "type": "array",
                  "minItems": 2,
                  "maxItems": 2,
                  "prefixItems": [
                    {
                      "anyOf": [
                        {
                          "$ref": "#/$defs/Number"
                        },
                        {
                          "$ref": "#/$defs/DatumValue"
                        }
                      ]
                    },
                    {
                      "anyOf": [
                        {
                          "$ref": "#/$defs/Number"
                        },
                        {
                          "$ref": "#/$defs/DatumValue"
                        }
                      ]
                    }
                  ]
                }
              ],
              "description": "A pixel or `datum(v)` coordinate on y, or an interval `[lo, hi]` of them. Only a datum feeds the scale the layer infers."
            },
            "anchor": {
              "enum": ["start", "middle", "end", "baseline"],
              "description": "Which point of the ref lands on a point coordinate. \"baseline\" is the ref's origin, its local 0.",
              "default": "middle"
            }
          },
          "anyOf": [
            {
              "required": ["x"]
            },
            {
              "required": ["y"]
            }
          ]
        },
        "refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateOperandIR"
          }
        }
      }
    },
    "NestConstraint": {
      "description": "Nest the inner ref in the outer one (`refs: [outer, inner]`) with padding on each given axis.",
      "type": "object",
      "required": ["type", "refs", "options"],
      "properties": {
        "type": {
          "const": "nest"
        },
        "options": {
          "type": "object",
          "properties": {
            "x": {
              "$ref": "#/$defs/Number",
              "description": "Padding on x, in pixels. Omitted, x is not constrained."
            },
            "y": {
              "$ref": "#/$defs/Number",
              "description": "Padding on y, in pixels. Omitted, y is not constrained."
            }
          },
          "anyOf": [
            {
              "required": ["x"]
            },
            {
              "required": ["y"]
            }
          ]
        },
        "refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateOperandIR"
          }
        }
      }
    },
    "ZAboveConstraint": {
      "description": "The first ref paints in front of the second.",
      "type": "object",
      "required": ["type", "refs"],
      "properties": {
        "type": {
          "const": "zAbove"
        },
        "options": {
          "type": "object",
          "properties": {}
        },
        "refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateOperandIR"
          }
        }
      }
    },
    "ZBelowConstraint": {
      "description": "The first ref paints behind the second.",
      "type": "object",
      "required": ["type", "refs"],
      "properties": {
        "type": {
          "const": "zBelow"
        },
        "options": {
          "type": "object",
          "properties": {}
        },
        "refs": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/RelateOperandIR"
          }
        }
      }
    },
    "ConstraintIR": {
      "oneOf": [
        {
          "$ref": "#/$defs/AlignConstraint"
        },
        {
          "$ref": "#/$defs/DistributeConstraint"
        },
        {
          "$ref": "#/$defs/PositionConstraint"
        },
        {
          "$ref": "#/$defs/NestConstraint"
        },
        {
          "$ref": "#/$defs/ZAboveConstraint"
        },
        {
          "$ref": "#/$defs/ZBelowConstraint"
        }
      ]
    },
    "RectMark": {
      "description": "A rectangle. Box geometry via the shared dims channels.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "rect"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge position."
        },
        "cx": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center x."
        },
        "x2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Right edge position."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
        },
        "cy": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center y."
        },
        "y2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Other y edge position."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1.",
          "default": 1
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "key": {
          "type": "string",
          "description": "Internal per-node key override."
        },
        "rx": {
          "$ref": "#/$defs/Number",
          "description": "Corner radius, x. Default: `ry`, or 0 when neither is given."
        },
        "ry": {
          "$ref": "#/$defs/Number",
          "description": "Corner radius, y. Default: `rx`, or 0 when neither is given."
        },
        "aspectRatio": {
          "$ref": "#/$defs/Number",
          "description": "Width over height. A size given on one axis gives the other: `w: fr(1)` or `w: datum(1)` with `aspectRatio: 1` is a square whose side is one length on both axes. With a size on both axes, or on neither, it is the largest box of this ratio in them."
        },
        "inset": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Pixels drawn in from each side of the space the rect fills, on an axis where it has no size or span of its own (a bar's width in a spread or a partition cell), so neighbors are drawn apart. A side the rect sizes itself, such as a bar's data height, is never inset. It changes only what is drawn: the rect's box stays the space it was given. Also `percent(n)`, n percent of that space on each axis: `percent(10)` draws a bar at 80% of its band. The percent and any pixels added to it are each 0 or more.",
          "default": 0
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "CircleMark": {
      "description": "A circle: an ellipse locked to a 1:1 aspect ratio, with the same box dimensions. Its size is set by at most one of r, area, w, or h and applies to both axes; with none, the circle fills the space it is given.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "circle"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge position."
        },
        "cx": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center x."
        },
        "x2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Right edge position."
        },
        "w": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Width."
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
        },
        "cy": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center y."
        },
        "y2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Other y edge position."
        },
        "h": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Height."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "r": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Radius. The diameter is 2r for a number (pixels), a field name, or an accessor alike. Pass at most one of r, area, w, and h."
        },
        "area": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Area. A number is square pixels. A field name or an accessor is data, summed over the mark's rows, and the circle's area is proportional to it, so its radius grows with the square root. Pass at most one of r, area, w, and h."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "opacity": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Opacity, 0 to 1, applied to fill and stroke: a number, a field name, or a per-datum accessor (in JS also a `live(...)` value, which does not cross the wire).",
          "default": 1
        },
        "fillOpacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity of the fill alone, 0 to 1. The stroke keeps `opacity`."
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "EllipseMark": {
      "description": "An ellipse. Box geometry via the shared dims channels; paint is `paint` plus fillOpacity.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "ellipse"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge position."
        },
        "cx": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center x."
        },
        "x2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Right edge position."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
        },
        "cy": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center y."
        },
        "y2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Other y edge position."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1.",
          "default": 1
        },
        "fillOpacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity of the fill alone, 0 to 1. The stroke keeps `opacity`."
        },
        "aspectRatio": {
          "$ref": "#/$defs/Number",
          "description": "Width over height. A size given on one axis gives the other: `w: fr(1)` or `w: datum(1)` with `aspectRatio: 1` is a square whose side is one length on both axes. With a size on both axes, or on neither, it is the largest box of this ratio in them."
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "PetalMark": {
      "description": "A polar-only wedge/petal shape (Petal.tsx). Box geometry via the shared dims channels.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "petal"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge position."
        },
        "cx": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center x."
        },
        "x2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Right edge position."
        },
        "w": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Width."
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
        },
        "cy": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center y."
        },
        "y2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Other y edge position."
        },
        "h": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Height."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "TextMark": {
      "description": "A text label. Box geometry via the shared dims channels positions the text anchor.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "text"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge position."
        },
        "cx": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center x."
        },
        "x2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Right edge position."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
        },
        "cy": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center y."
        },
        "y2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Other y edge position."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "key": {
          "type": "string",
          "description": "Internal per-node key override."
        },
        "wrap": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "object",
              "properties": {
                "w": {
                  "type": "number",
                  "exclusiveMinimum": 0,
                  "description": "The most a row may take, in pixels."
                }
              },
              "required": ["w"]
            },
            {
              "type": "object",
              "properties": {
                "cols": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "How many go in each row but the last."
                }
              },
              "required": ["cols"]
            }
          ],
          "description": "Start a new row between the words where that is best, by the `minimize` of the chart or layer around it. `{ w }` also limits how wide a row may be, and `{ cols }` puts that many in each row instead."
        },
        "text": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Text content (raw channel — a literal, field name, or accessor)."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant.",
          "default": "black"
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "font": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/FontSpec"
            }
          ],
          "description": "The text's font: a text style (TextStyle(\"title\")), a field name or accessor whose value the field's `font` range maps (a `scales` entry's Font.modular or Font.styles), or a literal font ({ size: 14, family: \"Georgia, serif\", weight: 600, style: \"italic\" }). A field the font leaves out is filled in from TextStyle(\"body\"). Omitted, TextStyle(\"body\"): 12 pixels, system-ui, in the default theme."
        },
        "debugBoundingBox": {
          "type": "boolean",
          "description": "Draw the text's bounding box, for layout debugging.",
          "default": false
        },
        "rotate": {
          "$ref": "#/$defs/Number",
          "description": "Rotation in degrees, clockwise on screen, about the text anchor.",
          "default": 0
        },
        "textAnchor": {
          "enum": ["start", "middle", "end"],
          "description": "Where the text anchor — the local origin `rotate` pivots about and `x` places — sits along the string: its first character, center, or last character. `cx` places the center of the text's box whatever the anchor.",
          "default": "start"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "ImageMark": {
      "description": "An embedded raster/SVG image. Box geometry via the shared dims channels.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "image"
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Left edge position."
        },
        "cx": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center x."
        },
        "x2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Right edge position."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge on y: the top edge where y reads top-down, the bottom edge where it grows upward."
        },
        "cy": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center y."
        },
        "y2": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Other y edge position."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "dims": {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisDimsValue"
          },
          "description": "Box dimensions by axis name: x/y, or a name the enclosing coordinate space declares (polar theta/r, geo lon/lat). Each value is a position (like x) or an interval {min, center, max, size, embedded}."
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "key": {
          "type": "string",
          "description": "Internal per-node key override."
        },
        "href": {
          "type": "string",
          "description": "Image URL or data URI."
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1."
        },
        "preserveAspectRatio": {
          "type": "string",
          "description": "Raw SVG preserveAspectRatio value.",
          "default": "xMidYMid meet"
        },
        "aspectRatio": {
          "$ref": "#/$defs/Number",
          "description": "Width over height. A size given on one axis gives the other: `w: fr(1)` or `w: datum(1)` with `aspectRatio: 1` is a square whose side is one length on both axes. With a size on both axes, or on neither, it is the largest box of this ratio in them."
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "PolygonMark": {
      "description": "A closed polygon defined by local-coordinate points (in the frame the polygon sits in: top-down on a plain canvas, upward inside a continuous y), given literally or read from a field. No dims channels — the bbox is computed from `points`.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "polygon"
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "points": {
          "anyOf": [
            {
              "type": "array",
              "items": {
                "type": "array",
                "minItems": 2,
                "maxItems": 2,
                "prefixItems": [
                  {
                    "$ref": "#/$defs/Number"
                  },
                  {
                    "$ref": "#/$defs/Number"
                  }
                ]
              }
            },
            {
              "type": "string"
            }
          ],
          "description": "Vertex list, at least 3 points — either a literal ring, or the name of a field holding one ring per row (which is how one mark draws a whole basemap)."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant.",
          "default": "black"
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1, applied to both fill and stroke.",
          "default": 1
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "BlankMark": {
      "description": "An invisible sizing/positioning guide — a rect that emits no display items at all, with a restricted channel set (no x/y/cx/cy/x2/y2/theta/r — position it via a layout operator).",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "blank"
        },
        "emX": {
          "type": "boolean",
          "description": "Embed x in the parent's x space."
        },
        "emY": {
          "type": "boolean",
          "description": "Embed y in the parent's y space."
        },
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides.",
          "default": 0
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides.",
          "default": 0
        },
        "fill": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Fill color. A blank never paints; `fill` only seeds the shared color scale."
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "LegendMark": {
      "description": "`legend(field, legend?)`: the legend of a color field, as a node to place by hand: the one its `scales` entry states, else the one its scale draws. The chart's own legend block does not draw it again.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "legend"
        },
        "field": {
          "type": "string",
          "description": "A key of `scales`: a declared unit's name, or the name of a column in no declared unit."
        },
        "legend": {
          "$ref": "#/$defs/Legend",
          "description": "A member of the `Legend` family. Omitted, the one the field's `scales` entry states, else `Legend.ramp()` for a gradient and `Legend.swatches()` for a palette."
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "RegionMark": {
      "description": "Draws the cell it is in, such as a partition's cell. It has no size or position of its own: on each axis where it is in a cell, it is that cell, placed by its data through the partition's scale, and on an axis where it is in no cell, it fills the space it is given. It draws the cell's outline when the cell has one (a hexagon of Binning.hex, a cell of Binning.voronoi), and a rectangle otherwise.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "region"
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint: a color, a field name or accessor for a color scale, or a pattern (`Pattern.lines()`). A CSS color name read from data is a category like any other, so give a literal color as a constant."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint: a color, a field name or accessor for a color scale, or a pattern, as for `fill`. Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1.",
          "default": 1
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "inset": {
          "$ref": "#/$defs/Number",
          "description": "Pixels drawn in from each side of the cell it is in, on each axis where it is in a cell. Paint only: layout still reads the whole cell. A cell thinner than twice the inset draws nothing.",
          "default": 0
        },
        "debug": {
          "type": "boolean"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "LineMark": {
      "description": "A path. Given `x` and `y`, the shape form: the mark owns its rows and draws one path per group through them, sorted by `x`. Without them, the connector form: the path between the centers of consecutive marks another flow placed, in bag form over a ref array, or pairwise `{from, to}` form over rows with two ref columns.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "line"
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "A line's path is never filled. `fill` is the channel the shared color scale reads: a field name or an accessor colors each line by group (it must be constant within the line), and it is the line color when `stroke` is omitted."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Line paint: a color, a pattern, or a field name or accessor for a color scale (constant within the line). Defaults to `fill`."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Line thickness in pixels.",
          "default": 1
        },
        "strokeDasharray": {
          "type": "string",
          "description": "Raw SVG stroke-dasharray (e.g. \"12\") for a dashed line."
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1."
        },
        "blendMode": {
          "enum": [
            "normal",
            "multiply",
            "screen",
            "overlay",
            "color",
            "luminosity"
          ],
          "description": "How connectors mix where they overlap (CSS `mix-blend-mode`).",
          "default": "normal"
        },
        "curve": {
          "$ref": "#/$defs/Curve",
          "description": "Screen-space path shape, made by a call in the Curve family: Curve.linear(), Curve.step(), Curve.monotone(), Curve.smooth(), Curve.catmullRom(), Curve.bezier({bend}), Curve.orthogonal({bend, turn}), Curve.arc({direction}) or Curve.perfectArrows({bow, ...}). Curve.step(), Curve.linear(), Curve.monotone() and Curve.smooth() are read over the parameter of the run, from the least to the most smooth. Curve.step() holds every value that depends on the ordering field until the next point, then jumps: a staircase when the ordering field is an axis (a line chart over years), and straight jumps between the points when it is not (a connected scatter plot). Curve.monotone() is piecewise monotone: between two neighboring points each coordinate only rises or only falls, so the curve never goes past either point. It does not make the whole line monotone: the line still turns where the data turns, and the turn sits exactly on the data point. For a path in x and y (a connected scatter plot) this holds for x and y separately, over the ordering field. It is the same curve as d3 curveMonotoneX and Vega-Lite interpolate \"monotone\". Curve.smooth() rounds a peak a little past its point, but keeps a run of equal values flat. Curve.catmullRom() is a centripetal Catmull-Rom through the points on screen. It can overshoot between points, and it is not used when reading values over time (a mark moving along the run follows a data-space curve). Omitted, it is Curve.monotone() on a homogeneous continuous connection axis, else Curve.linear(). The shape form reads its curve over x, so it takes Curve.linear(), Curve.step(), Curve.monotone() or Curve.smooth(), and Curve.monotone() when omitted."
        },
        "dir": {
          "enum": ["x", "y"],
          "description": "Connection axis. Omitted, a Curve.bezier() and a Curve.orthogonal() run along the axis the line's flow orders it on (a line over years spread on x), or else the axis its points spread over more (y on a tie), or x in a space whose axes are in different units."
        },
        "source": {
          "description": "Anchor-mode start point: a normalized [fx, fy] on the mark's bbox, or a start/middle/end keyword."
        },
        "target": {
          "description": "Anchor-mode end point; see `source`."
        },
        "from": {
          "type": "string",
          "description": "Pairwise form: column holding the source ref."
        },
        "to": {
          "type": "string",
          "description": "Pairwise form: column holding the target ref."
        },
        "along": {
          "type": "string",
          "description": "Names a flow tier by its `by` field: that tier becomes the path tier (threading its groups in order) and every OTHER grouping tier splits. Omitted: the path tier is inferred from the flow shape. Naming a field that matches no tier, or using `along` where the mark doesn't fuse over this chart's own flow (a refs bag, or the pairwise from/to form), is an error."
        },
        "emX": {
          "type": "boolean",
          "description": "Blank-fusion anchor key: placed directly in `.mark()` position, `line(opts)` elaborates to an invisible anchor tier (a `blank()` carrying just `{w, h, emX, emY}`) plus this connector — see the `mark` construct's doc. Ignored by `line` itself."
        },
        "emY": {
          "type": "boolean",
          "description": "Blank-fusion anchor key — see `emX`. Ignored by `line` itself."
        },
        "w": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Blank-fusion anchor key — see `emX`. Ignored by `line` itself."
        },
        "h": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Blank-fusion anchor key — see `emX`. Ignored by `line` itself."
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Shape form: each row's x, a numeric or time column, a field expression, or an accessor. The path runs through the rows sorted by x, read between them as `curve` says; two rows of one group at one x are an error. Needs `y`."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Shape form: each row's y, a position on the y axis. Needs `x`."
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "RibbonMark": {
      "description": "A filled band. Given `x` (with `h`) or `y` (with `w`), the shape form: the mark owns its rows and draws one band per group, from its baseline to `h` at each row's `x` (or to `w` at each row's `y`), sorted by it. Without them, the connector form: a band between the facing edges of consecutive marks another flow placed (sankey ribbons, bands between bars).",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "ribbon"
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint of the band: a color, a pattern, or a field name or accessor for a color scale (constant within the band). Omitted, the band takes the color of the marks it connects."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint of the band's outline: a color, a pattern, or a field name or accessor for a color scale (constant within the band)."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 0
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity, 0 to 1."
        },
        "blendMode": {
          "enum": [
            "normal",
            "multiply",
            "screen",
            "overlay",
            "color",
            "luminosity"
          ],
          "description": "How bands mix where they overlap (CSS `mix-blend-mode`).",
          "default": "normal"
        },
        "dir": {
          "enum": ["x", "y"],
          "description": "Connection axis."
        },
        "curve": {
          "$ref": "#/$defs/Curve",
          "description": "Screen-space band-edge shape, made by a call in the Curve family: Curve.linear(), Curve.bezier(), Curve.step(), Curve.monotone(), Curve.smooth() or Curve.catmullRom(). Curve.step() steps both edges, as a stepped area does. Curve.monotone() is piecewise monotone: between two neighboring points each edge only rises or only falls, so it never goes past either point, though the band still turns where the data turns (d3 curveMonotoneX, Vega-Lite interpolate \"monotone\"); Curve.smooth() is a rounder reading over the same parameter, and can go a little past a point; Curve.catmullRom() is a centripetal Catmull-Rom on screen and can overshoot. Omitted, it is Curve.monotone() on a homogeneous continuous connection axis, else a Curve.bezier() band. The shape form reads its curve over x (or y), so it takes Curve.linear(), Curve.step(), Curve.monotone() or Curve.smooth(), and Curve.monotone() when omitted."
        },
        "from": {
          "type": "string"
        },
        "to": {
          "type": "string"
        },
        "along": {
          "type": "string",
          "description": "Names a flow tier by its `by` field: that tier becomes the path tier (threading its groups in order) and every OTHER grouping tier splits. Omitted: the path tier is inferred from the flow shape. Naming a field that matches no tier, or using `along` where the mark doesn't fuse over this chart's own flow (a refs bag, or the pairwise from/to form), is an error."
        },
        "emX": {
          "type": "boolean",
          "description": "Blank-fusion anchor key: placed directly in `.mark()` position, `ribbon(opts)` elaborates to an invisible anchor tier (a `blank()` carrying just `{w, h, emX, emY}`) plus this connector — see the `mark` construct's doc. Ignored by `ribbon` itself."
        },
        "emY": {
          "type": "boolean",
          "description": "Blank-fusion anchor key — see `emX`. Ignored by `ribbon` itself."
        },
        "w": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Shape form with `y`: the band's width at each row, an amount from its baseline (negative values extend the other way). Connector form: a blank-fusion anchor key (see `emX`), ignored by `ribbon` itself."
        },
        "h": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Shape form with `x`: the band's height at each row, an amount from its baseline (negative values extend below it), so a stack can place it. Connector form: a blank-fusion anchor key (see `emX`), ignored by `ribbon` itself."
        },
        "x": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Shape form: each row's x, a numeric or time column, a field expression, or an accessor. The band runs through the rows sorted by x, read between them as `curve` says; two rows of one group at one x are an error. Needs `h`."
        },
        "y": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Shape form: each row's y, for a band that runs up the y axis. Needs `w`."
        },
        "inset": {
          "$ref": "#/$defs/Number",
          "description": "Shape form: pixels the band is drawn in by from each end of its parameter, so the bands in the cells of a partition are drawn apart. Its values are not drawn in: the band stays on the baseline its data gives it, as a bar's data height is never inset. It changes only what is drawn: the band's box is the same. Not allowed on the connector form."
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "EncloseMark": {
      "description": "Draw an outline around a set of nodes, under them: their padded bounding box (`Shape.box()`, the default), the smallest ellipse around them (`Shape.oval()`), the padded members with arc corners (`Shape.fillet()`), or a smooth region (`Shape.blob()`, `Shape.hull()`, `Shape.spine()`), kept out of the nodes in `avoiding`. Combinator form `enclose(opts, children)`: fresh children are laid out in the box it is handed less `padding` on each side, with their baselines at its origin, which it passes up unchanged (the outline reaches one `padding` past each edge of the members' box), and `ref(...)` children are enclosed where they already are. Bag form over a ref array (`chart(selectAll(name)).mark(enclose(opts))`), one outline per group when the flow groups the refs. Flow-step form `.flow(..., enclose(opts), ...)`: an outline around each group's subtree, laid out with it, so the operator above packs or places the outlined group and an outer `enclose` hugs this outline; in a chart's `operators`, its IR is this mark's.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "enclose"
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over this whole drawing, drawn after layout so no box moves: an `Effect` strategy (`Effect.shadow()`), or a list of them applied in order (`[Effect.roughen(), Effect.shadow()]`)."
        },
        "padding": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Pixels between the members and the outline: a number, or a field name or accessor read once per enclosed group (constant within the group). For a blob or fillet, the distance from each member's own outline (around a line's whole length). Around a member with no size of its own, how far inside the outline the member's shape is.",
          "default": 2
        },
        "shape": {
          "$ref": "#/$defs/Shape",
          "description": "The outline, made by a call in the Shape family: Shape.box({rx, ry}) draws the padded bounding box with rounded corners (the default). Shape.oval() draws the smallest-area ellipse around the padded members, rotated to follow them. Shape.fillet({radius, neck, holes}) draws the padded members with every concave corner a circular arc of `radius`, the contour of a bubble treemap. Shape.blob({convexity, connection, neck, holes, separate}) draws a smooth region: the members split into pieces by `connection`, each joined by a spanning tree of tubes and filled up to `convexity` (0 the tree, 1 the padded hull, 2 the oval). Shape.hull() is a blob with convexity 1 and neck 1 (the padded convex hull, rounded), and Shape.spine() is a blob with convexity 0 (the spanning tree of tubes alone); any option overrides the preset. Around a fresh member with no size of its own (a `tile`, a region), the outline is the space it is given: Shape.box() is that space (a `tile`'s Voronoi cell, when it is in one) and Shape.oval() the oval inscribed in it, and the member fills the outline; Shape.fillet() and Shape.blob() are an error there."
        },
        "avoiding": {
          "$ref": "#/$defs/NodeSelectionIR",
          "description": "Nodes the outline stays out of, whatever its shape: a list of nodes or refs, or a `selectAll(name)` selection. A listed node that is also a member is ignored. The outline is cut around each avoided node grown by `clearance`, never into the padded members, and a blob's or fillet's links route around them."
        },
        "clearance": {
          "type": "number",
          "minimum": 0,
          "description": "Pixels kept between the outline and each avoided node, and between a piece of a blob with `separate` and the other pieces' padded members and links. Default: `padding`."
        },
        "fill": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Fill paint of the outline: a color, a pattern, or a field name or accessor for a color scale (constant within the enclosed group)."
        },
        "stroke": {
          "anyOf": [
            {
              "$ref": "#/$defs/ChannelValue"
            },
            {
              "$ref": "#/$defs/Pattern"
            }
          ],
          "description": "Stroke paint of the outline: a color, a pattern, or a field name or accessor for a color scale (constant within the enclosed group). Default a light gray."
        },
        "strokeWidth": {
          "$ref": "#/$defs/Number",
          "description": "Stroke width in pixels.",
          "default": 1
        },
        "strokeDasharray": {
          "type": "string",
          "description": "Raw SVG stroke-dasharray (e.g. \"4 2\") for a dashed outline."
        },
        "opacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity of the whole outline, fill and stroke, 0 to 1.",
          "default": 1
        },
        "fillOpacity": {
          "$ref": "#/$defs/Number",
          "description": "Opacity of the fill alone, 0 to 1. The stroke keeps `opacity`, so a tinted region can keep a full-strength outline."
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "MarkFnMark": {
      "description": "Python-bridge: a registered `(data) -> ChartBuilder` lambda, resolved via the bridge.",
      "type": "object",
      "required": ["type"],
      "additionalProperties": true,
      "properties": {
        "type": {
          "const": "mark-fn"
        },
        "lambdaId": {
          "type": "string"
        },
        "name": {
          "type": "string"
        },
        "label": {
          "$ref": "#/$defs/LabelIR"
        },
        "relate": {
          "$ref": "#/$defs/RelateIR"
        },
        "zOrder": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "hidden": {
          "anyOf": [
            {
              "type": "boolean"
            },
            {
              "$ref": "#/$defs/BridgeLambdaSentinel"
            }
          ]
        },
        "tooltip": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "array",
              "items": {
                "type": "string"
              }
            }
          ]
        },
        "debug": {
          "type": "boolean"
        },
        "translate": {
          "$ref": "#/$defs/Translate"
        }
      }
    },
    "LeafMarkIR": {
      "oneOf": [
        {
          "$ref": "#/$defs/RectMark"
        },
        {
          "$ref": "#/$defs/CircleMark"
        },
        {
          "$ref": "#/$defs/EllipseMark"
        },
        {
          "$ref": "#/$defs/PetalMark"
        },
        {
          "$ref": "#/$defs/TextMark"
        },
        {
          "$ref": "#/$defs/ImageMark"
        },
        {
          "$ref": "#/$defs/PolygonMark"
        },
        {
          "$ref": "#/$defs/BlankMark"
        },
        {
          "$ref": "#/$defs/LegendMark"
        },
        {
          "$ref": "#/$defs/RegionMark"
        },
        {
          "$ref": "#/$defs/LineMark"
        },
        {
          "$ref": "#/$defs/RibbonMark"
        },
        {
          "$ref": "#/$defs/EncloseMark"
        },
        {
          "$ref": "#/$defs/MarkFnMark"
        }
      ]
    },
    "AxisOptions": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "properties": {
            "title": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "const": false
                }
              ],
              "description": "Axis title. A string sets it; false suppresses the inferred title."
            },
            "at": {
              "anyOf": [
                {
                  "enum": ["start", "end"]
                },
                {
                  "$ref": "#/$defs/Number"
                },
                {
                  "type": "string"
                }
              ],
              "description": "Under a coordinate transform, where the axis sits along the other coordinate: \"start\" or \"end\" for an edge of the coordinate space, or a value of the other coordinate (a number, or a category). Omitted, the axis sits at the start, or at the end where the other coordinate grows out of a fixed zero, as a radius does from the center: a polar angle axis sits on the outer ring. Under a coordinate transform the options are title and at only."
            },
            "side": {
              "enum": ["start", "end"],
              "description": "Which frame edge the axis sits on: \"start\" is the near (origin) edge, \"end\" the far edge. Omitted, a continuous x-axis sits at the visual bottom."
            },
            "label": {
              "anyOf": [
                {
                  "$ref": "#/$defs/AxisLabelOptions"
                },
                {
                  "type": "object",
                  "properties": {
                    "type": {
                      "enum": ["firstFit", "bestFit"]
                    },
                    "alternatives": {
                      "type": "array",
                      "items": {
                        "$ref": "#/$defs/AxisLabelOptions"
                      },
                      "minItems": 1,
                      "description": "The alternatives, in order of preference."
                    },
                    "by": {
                      "anyOf": [
                        {
                          "type": "string"
                        },
                        {
                          "$ref": "#/$defs/FieldAccessor"
                        }
                      ],
                      "description": "Make one decision for each group of rows with the same value of this field."
                    }
                  },
                  "required": ["type", "alternatives"]
                }
              ],
              "description": "How the axis's labels are drawn: their angle and their alignment, per level, or whether they are hidden. A firstFit or bestFit value is a choice among such options."
            },
            "levels": {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "type": "boolean"
                  },
                  {
                    "$ref": "#/$defs/Calendar"
                  }
                ]
              },
              "description": "The axis's levels, its bands of labels, by depth, nearest the plot first. Every axis on the dim has levels: a numeric axis one (its ticks), a time axis two (the level and step its domain picks for about 10 ticks, then that level's parent), and an ordinal axis one per split, plus one per bin before the last of a chained key (field(x).bin(Calendar.year).bin(Calendar.month) gives a month level and a year level). Each entry sets the level at its depth: true keeps it as inferred, false hides it, and a Calendar value names its cells: a time row's partition, or, on an ordinal axis over cells of time, the cells that group its slots: each slot falls in the cell that holds its start, so Calendar.month over week slots puts each week in the month it starts in (a level finer than the slots is an error). Depths the list does not reach stay as inferred; on the outermost axis, Calendar values past the inferred levels add levels. An entry that cannot apply is an error that lists the axis's levels. The other per-level options (label.angle, label.align, divider) use the same depths and the same rule: a plain value applies to every level where it can, and an array entry that cannot apply at its depth, or one past the last level, is this error. In JS a level's labels can be custom: Calendar.quarter.format(fn), with fn a function of the cell; an entry with a format is JS-only (it has no wire form)."
            },
            "divider": {
              "anyOf": [
                {
                  "type": "boolean"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "boolean"
                  }
                }
              ],
              "description": "Whether each level of an ordinal axis draws dividers: a line in each gap where its runs break, through every level whose runs also break there. Omitted, a level draws them when it partitions the value of the level inside it, that is, both bin the same column: a year level over a month level of one date (a chained key field(x).bin(Calendar.year).bin(Calendar.month), nested splits that bin the same column, or a coarser Calendar entry of levels), or numeric bins inside bins. Categories nested in other categories (a lake over its species) draw none, nor does the innermost level. true turns a level's dividers on and false turns them off. A continuous axis's level has ticks, not regions, so a plain value applies to every ordinal level and skips the continuous ones; an array is per level, by the same depths as levels, nearest the plot first, with a depth past its end left as inferred, and true at a continuous level's depth, or an entry past the last level, is an error."
            }
          }
        }
      ],
      "description": "One axis's options: a boolean shows or hides it (title inferred); an object sets title, side, label (angle and align), its levels, and their dividers, or, under a coordinate transform, title and at."
    },
    "AxisLabelOptions": {
      "type": "object",
      "properties": {
        "wrap": {
          "anyOf": [
            {
              "const": true
            },
            {
              "type": "object",
              "properties": {
                "w": {
                  "type": "number",
                  "exclusiveMinimum": 0,
                  "description": "The most a row may take, in pixels."
                }
              },
              "required": ["w"]
            },
            {
              "type": "object",
              "properties": {
                "cols": {
                  "type": "integer",
                  "minimum": 1,
                  "description": "How many go in each row but the last."
                }
              },
              "required": ["cols"]
            }
          ],
          "description": "Break the category labels nearest the plot onto more rows, between words, where that is best by the `minimize` of the chart around them. A label takes no more room along the axis than its band has, so it stays `spacing` from its neighbors. One with a long word takes more where its neighbors can spare it. `{ w }` also limits how wide a label may be, and `{ cols }` puts that many words in each row instead."
        },
        "spacing": {
          "anyOf": [
            {
              "type": "number",
              "minimum": 0
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "The least distance between two category labels next to each other, in pixels or as `atLeast(n)`, which wraps and choices keep. Omitted, three quarters of the size of their type for labels that wrap, and 2 px for others."
        },
        "angle": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Number"
              }
            },
            {
              "enum": ["auto"]
            },
            {
              "type": "object",
              "properties": {
                "type": {
                  "enum": ["firstFit", "bestFit"]
                },
                "alternatives": {
                  "type": "array",
                  "items": {
                    "anyOf": [
                      {
                        "$ref": "#/$defs/Number"
                      },
                      {
                        "type": "array",
                        "items": {
                          "$ref": "#/$defs/Number"
                        }
                      }
                    ]
                  },
                  "minItems": 1,
                  "description": "The alternatives, in order of preference."
                },
                "by": {
                  "anyOf": [
                    {
                      "type": "string"
                    },
                    {
                      "$ref": "#/$defs/FieldAccessor"
                    }
                  ],
                  "description": "Make one decision for each group of rows with the same value of this field."
                }
              },
              "required": ["type", "alternatives"]
            }
          ],
          "description": "Rotate tick and category labels by this many degrees, clockwise on screen (like Vega-Lite's labelAngle). A number applies to every level of the axis where it can (a time axis does not rotate its labels yet, so it skips their rows); an array is per level, by the same depths as `levels`, nearest the plot first, and an entry that cannot apply at its depth, or one past the last level, is an error; \"auto\" makes the category level nearest the plot a choice of 0, -45 or -90 degrees (reading up, ending at the tick) or hidden, so its labels do not collide, and leaves every other level upright (a number axis draws fewer ticks instead); a firstFit or bestFit value is a choice among angles."
        },
        "hidden": {
          "type": "boolean",
          "description": "Hide the axis's labels: no level's labels are drawn, and they take no space. A category axis's labels can be hidden; a continuous axis's cannot (nothing else carries its tick values), and hiding them is an error."
        },
        "align": {
          "anyOf": [
            {
              "enum": ["start", "center"]
            },
            {
              "type": "array",
              "items": {
                "anyOf": [
                  {
                    "enum": ["start", "center"]
                  },
                  {
                    "const": true
                  }
                ]
              }
            }
          ],
          "description": "Where each level's labels sit along the axis: \"center\" centers a label under what it names, \"start\" puts it at the start of its run, just past the divider before it (the first run starts at the axis start). Omitted, an ordinal axis's outer level over ordered groups (cells of time, numeric bins, or a column typed as ordered) starts its runs, and every other level centers: an outer level over unordered categories, the innermost level (one label per slot), and a continuous axis, whose labels name points. A plain value applies to every level where it can, so a plain \"start\" skips a continuous axis's levels; an array is per level, by the same depths as `levels`, nearest the plot first, with true keeping a level's inferred alignment, and \"start\" at a continuous level's depth, or an entry past the last level, is an error."
        }
      },
      "description": "How one axis's labels are drawn: their angle and their alignment, each per level by the same depths as `levels`, and whether they wrap."
    },
    "CoordAxesOptions": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/AxisOptions"
          }
        }
      ],
      "description": "A chart's or coord layer's axes: a boolean shows or hides every axis; an object sets each axis on its own, keyed by its name (x and y, or under a coord its coordinates' names)."
    },
    "GridOptions": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "additionalProperties": {
            "type": "boolean"
          }
        }
      ],
      "description": "A coord's grid lines: a boolean for every coordinate, or one per coordinate keyed by its name."
    },
    "AxesOptions": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "properties": {
            "x": {
              "$ref": "#/$defs/AxisOptions",
              "description": "Options for the x axis."
            },
            "y": {
              "$ref": "#/$defs/AxisOptions",
              "description": "Options for the y axis."
            }
          }
        }
      ],
      "description": "Per-node axis override: a boolean shows or hides both axes; an object sets each axis on its own."
    },
    "Background": {
      "anyOf": [
        {
          "type": "string"
        },
        {
          "$ref": "#/$defs/Pattern"
        },
        {
          "$ref": "#/$defs/UnitValue"
        },
        {
          "type": "object",
          "properties": {
            "fill": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/Pattern"
                },
                {
                  "$ref": "#/$defs/UnitValue"
                }
              ],
              "description": "The page's paint: a color, a role such as Tone(\"background\"), or a pattern."
            },
            "padding": {
              "type": "number",
              "minimum": 0,
              "description": "Pixels the page reaches past the box on each side. The padding is part of the box.",
              "default": 0
            }
          },
          "required": ["fill"]
        }
      ],
      "description": "A chart's or a layer's `background`: a paint (a color, a role such as Tone(\"background\"), or a pattern), or the page as a record { fill, padding }."
    },
    "LegendOptions": {
      "anyOf": [
        {
          "type": "boolean"
        },
        {
          "type": "object",
          "properties": {
            "side": {
              "enum": ["right", "left", "top", "bottom"],
              "description": "The side of the chart the block is seated past. A block on the top or the bottom lays its legends and their items out in a row."
            },
            "align": {
              "enum": ["start", "center", "end"],
              "description": "Where the block, title and example included, sits along its side: start is the top of a side column and the left of a row. Default start."
            },
            "title": {
              "type": "string",
              "description": "A line of text that heads the block, above its legends and its example."
            },
            "example": {
              "anyOf": [
                {
                  "const": true
                },
                {
                  "$ref": "#/$defs/LegendExample"
                }
              ],
              "description": "Hang the guides on one example of the chart's own mark instead of listing them: one of the chart's marks drawn again, at the plot's scales, with each field's guide seated on the part of the mark the field drives. A length gets a bracket along its part with the guide's title and the value read; an area gets the value read beside it and its title above the example; a paint gets its swatches or ramp. Beside the plot the example is under the listed legends. `true` draws the chart's first mark again."
            }
          }
        }
      ],
      "description": "A chart's legend block: a boolean draws it or not; an object places it. Each field's legend in it is stated in the field's `scales` entry (`legend`)."
    },
    "LegendExample": {
      "type": "object",
      "properties": {
        "where": {
          "type": "object",
          "additionalProperties": {},
          "description": "Values that pick the mark to draw again: the first mark whose rows all hold them. Omitted, the chart's first mark. None is an error."
        }
      },
      "description": "The example a legend block hangs its guides on (`legend: { example }`): the mark it is."
    },
    "AxisInterval": {
      "type": "object",
      "properties": {
        "min": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Start edge position."
        },
        "center": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Center position."
        },
        "max": {
          "$ref": "#/$defs/ChannelValue",
          "description": "End edge position."
        },
        "size": {
          "$ref": "#/$defs/ChannelValue",
          "description": "Size along the axis."
        },
        "embedded": {
          "type": "boolean",
          "description": "Embed this axis in the parent's space."
        }
      },
      "description": "One axis of a `dims` option as an interval: `size` is a size channel, `min`/`center`/`max` are position channels."
    },
    "FieldPredicate": {
      "type": "object",
      "properties": {
        "field": {
          "type": "string",
          "description": "The field whose value is tested."
        },
        "between": {
          "type": "array",
          "minItems": 2,
          "maxItems": 2,
          "prefixItems": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/Number"
            }
          ],
          "description": "The interval's ends, `[lo, hi]`, compared by value."
        },
        "closed": {
          "enum": ["both", "left", "right", "none"],
          "description": "Which ends of the interval are inclusive, as in polars' `is_between`.",
          "default": "both"
        }
      },
      "required": ["field", "between"],
      "description": "A field predicate, as `field(name).between(lo, hi, { closed })` builds it: the field it reads and the interval it tests."
    },
    "Length": {
      "type": "object",
      "properties": {
        "type": {
          "const": "length",
          "description": "The tag that marks a length."
        },
        "percent": {
          "type": "number",
          "description": "Percent of the room the length is laid out in."
        },
        "px": {
          "type": "number",
          "description": "Pixels added to the percent."
        },
        "fr": {
          "type": "number",
          "minimum": 0,
          "description": "Shares of the room the nearest scope divides."
        },
        "least": {
          "type": "number",
          "minimum": 0,
          "description": "Of a gap: the least it may be, in pixels."
        },
        "em": {
          "type": "number",
          "exclusiveMinimum": 0,
          "description": "A font size: this many times the base size of the Font.styles table it is written in."
        }
      },
      "required": ["type"],
      "description": "A length, as `percent(n)` or `fr(k)` builds it: a percent of the room it is laid out in plus pixels (`percent(n).offset(px)`), or a weight of `fr` shares of its nearest scope. As a gap, `atLeast(n)` builds a loose one."
    },
    "FontSpec": {
      "type": "object",
      "properties": {
        "size": {
          "anyOf": [
            {
              "type": "number",
              "exclusiveMinimum": 0
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "The size in pixels, or em(k) in a Font.styles table: k times the table's base size. On a `text` with a `w` or an `h`, fr(k): the largest at which the text fits in them."
        },
        "family": {
          "type": "string",
          "description": "A CSS font family, e.g. \"Georgia, serif\"."
        },
        "weight": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "type": "string"
            }
          ],
          "description": "A CSS font weight, e.g. 600 or \"bold\"."
        },
        "style": {
          "type": "string",
          "description": "A CSS font style, e.g. \"italic\"."
        }
      },
      "description": "A font, field by field. A field left out is filled in from the font around it: a mark's text style, or a Font.styles table's `base`."
    },
    "Scales": {
      "anyOf": [
        {
          "enum": ["shared", "independent"]
        },
        {
          "type": "object",
          "additionalProperties": {
            "$ref": "#/$defs/ScaleEntry"
          }
        }
      ],
      "description": "A chart's or layer's scales: \"shared\" or \"independent\" for every unit, or one entry per unit, keyed by the unit's name (a declared unit's, or a plain column's), beside the kind keys `discrete` and `continuous`."
    },
    "ScaleEntry": {
      "type": "object",
      "properties": {
        "domain": {
          "anyOf": [
            {
              "const": "independent"
            },
            {
              "type": "array",
              "minItems": 2,
              "maxItems": 2,
              "prefixItems": [
                {
                  "type": "number"
                },
                {
                  "type": "number"
                }
              ]
            },
            {
              "$ref": "#/$defs/ExtentDomain"
            }
          ],
          "description": "The unit's domain, which the chart then owns, on every channel that reads the unit: \"independent\", what the chart's own marks occupy, rounded as by default (a position outward to its axis's ticks, a color not at all); a pair [low, high], exactly that interval, not rounded (a value past it is drawn past the axis end, and colored as the end); or Domain.extent(), what the chart's own marks occupy, not rounded, and Domain.extent().nice(), rounded outward. Left out, the domain around it."
        },
        "color": {
          "$ref": "#/$defs/Color",
          "description": "The unit's color range, made by a call in the Color family: Color.palette(...) or Color.gradient(...). Under `discrete` a palette, under `continuous` a gradient."
        },
        "font": {
          "$ref": "#/$defs/Font",
          "description": "The unit's font range, made by a call in the Font family: Font.styles(...), a table of named fonts for a unit of levels such as TextStyle, or Font.modular(...), a ratio for a numeric or ordered field. A Font.styles that leaves out a style, or a field of one, takes it from the Font.styles around it. A kind key takes none."
        },
        "legend": {
          "anyOf": [
            {
              "const": false
            },
            {
              "$ref": "#/$defs/Legend"
            }
          ],
          "description": "The unit's legend: false for none, or a member of the Legend family (Legend.swatches(), Legend.ramp(), Legend.bracket()). In JS, a node to draw in its place. Omitted, the member its scale's kind draws by default. The chart that owns the unit's scale draws it in its legend block."
        },
        "size": {
          "type": "number",
          "exclusiveMinimum": 0,
          "description": "How many pixels long the top of the unit's domain is drawn. It fixes the unit's pixels per unit of data in the chart that owns the unit's domain, so every mark of the unit there is drawn at that scale: a bubble whose area is the top value is that wide, and a bar of the top value is that tall. Other values keep the channel's meaning (an area stays proportional to its value). Without it, the glyphs at points are fit so the largest is 30 pixels wide, and lengths in the plot fill the room the chart is given. Only the chart that owns the domain states it, and a kind key takes none."
        }
      },
      "description": "The parts of one unit's scale a chart states. A part left out is the one around it."
    },
    "ExtentDomain": {
      "type": "object",
      "properties": {
        "kind": {
          "const": "extent",
          "description": "The tag that marks an extent."
        },
        "rounded": {
          "type": "boolean",
          "description": "Set by `.nice()`: round the extent outward, to the ticks of an axis drawn over it, or to about 10 ticks. Omitted, not rounded."
        }
      },
      "required": ["kind"],
      "description": "Domain.extent(): the values a unit's marks occupy under the chart whose `scales` entry states it, on every channel. A bar occupies 0 to its value."
    },
    "Color": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "_tag": {
              "const": "palette",
              "description": "The tag that marks a palette."
            },
            "values": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "anyOf": [
                      {
                        "type": "string"
                      },
                      {
                        "$ref": "#/$defs/Pattern"
                      },
                      {
                        "$ref": "#/$defs/UnitValue"
                      }
                    ]
                  }
                },
                {
                  "type": "object",
                  "additionalProperties": {
                    "anyOf": [
                      {
                        "type": "string"
                      },
                      {
                        "$ref": "#/$defs/Pattern"
                      },
                      {
                        "$ref": "#/$defs/UnitValue"
                      }
                    ]
                  }
                }
              ],
              "description": "A scheme name (`\"tableau10\"`), a list of paints cycled by index, or a map from each value to its paint. A paint is a color or a pattern."
            }
          },
          "required": ["_tag", "values"]
        },
        {
          "type": "object",
          "properties": {
            "_tag": {
              "const": "gradient",
              "description": "The tag that marks a gradient."
            },
            "stops": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "type": "array",
                  "items": {
                    "type": "string"
                  }
                }
              ],
              "description": "A scheme name, or a list of color stops."
            }
          },
          "required": ["_tag", "stops"]
        }
      ],
      "description": "A color scale, as the Color family makes it: a palette, which gives each value a paint, or a gradient over a numeric value."
    },
    "ChartOptions": {
      "type": "object",
      "properties": {
        "w": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Width of the chart's plot in pixels. Its axes, titles and legend, and labels placed beside its marks, add around it. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "h": {
          "anyOf": [
            {
              "$ref": "#/$defs/Number"
            },
            {
              "$ref": "#/$defs/Length"
            }
          ],
          "description": "Height of the chart's plot in pixels. Its axes, titles and legend, and labels placed beside its marks, add around it. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
        },
        "coord": {
          "description": "Coordinate transform for the whole chart, made by a call in the Coord family: Coord.polar(), Coord.clock(), Coord.wavy(), ..."
        },
        "axes": {
          "$ref": "#/$defs/CoordAxesOptions",
          "description": "Draw this chart's axes: a boolean for both axes, or per-axis options keyed by axis name. It applies at this chart: a nested chart reads its own, and draws only the axes of the domains it owns. A chart that turns an axis off hides it; no chart inside it draws that axis instead. Under a coord, the keys are its coordinates' names (theta and r under Coord.polar() and Coord.clock(), lon and lat under Coord.geo(), a, b and c under Coord.ternary()) or x and y, and an object turns on each axis it leaves out. A coord's axes are drawn only when axes is given (#1110). A chart nested in a coord takes the same keys, the nearest enclosing coord's names or x and y, and the coord draws its axes along the chart's own box, ticked from the chart's data 0.",
          "default": true
        },
        "grid": {
          "$ref": "#/$defs/GridOptions",
          "description": "Under a coord, draw grid lines: lines of constant coordinate at the ticks of each continuous axis, drawn through the coord so they bend with it. A boolean for both coordinates, or one per coordinate keyed by its name. A chart in linear coordinates has no grid lines yet.",
          "default": false
        },
        "legend": {
          "$ref": "#/$defs/LegendOptions",
          "description": "This chart's legend block: false draws none, and { side, align, title } places it; { example } hangs its guides on one example of the chart's mark. The block holds the legend of each scale the chart owns that has no place in the plot: a color scale, and a length scale (the widths of a space with no origin, such as a streamgraph's thickness). What each field's legend is, or false for none, is stated in its `scales` entry (`legend`). Omitted, every legend is drawn right of the plot, top-aligned, and a length's legend only along a dimension whose axes the chart draws: it stands in for that dimension's axis. Turned off, the marks keep their colors and sizes and only the legends are dropped."
        },
        "padding": {
          "$ref": "#/$defs/Number",
          "description": "A margin in pixels between a non-linear coordinate space's drawing (a polar disc, a map) and the edge of the chart's box. Under a coordinate space `w` and `h` are the size of its plot, and its axes and labels take their own room around it, so the default is none. It has no effect on a chart in linear coordinates.",
          "default": 0
        },
        "background": {
          "$ref": "#/$defs/Background",
          "description": "The page under the chart's whole box, its axes, titles, legend and labels included: a color, a role such as Tone(\"background\"), read in the chart's own `scales`, or a pattern; or a record { fill, padding } whose padding, in pixels, grows the page and the chart's box past the chart on each side. It is a rect nested around the chart with that padding (default 0) and painted below it. Omitted, the chart has no page and what is under it shows through."
        },
        "minimize": {
          "type": "array",
          "items": {
            "$ref": "#/$defs/Cost"
          },
          "minItems": 1,
          "description": "What is best, for the `bestFit` choices and the wraps inside: a list of terms made by calls in the Cost family, compared in order, so a later term only breaks the ties of the ones before it, and then the earlier alternative wins. They are all settled together by it, and what is outside cannot change them, but is charged for what is drawn there. Omitted, they are part of the solve around it, and the whole render is one with `[Cost.overflow(), Cost.overlap(), Cost.shrink(), Cost.rows()]`. In JS a term can also be an object with a `row` or a `box` function."
        },
        "scales": {
          "$ref": "#/$defs/Scales",
          "description": "This chart's scales: \"shared\" (every scale is the one around it), \"independent\" (it owns the scale of every unit its marks use), or a record with one entry per unit, keyed by the unit's name (a declared unit's name, which covers every column in it, or the name of a column in no declared unit, which is its own unit), that states the parts of the unit's scale it sets: { rain: { domain: \"independent\" } } owns the domain, { pct: { domain: [0, 100] } } owns it and states it, { species: { color: Color.palette(\"tableau10\") } } gives the color range. { Population: { size: 60 } } draws the top of its domain 60 pixels long, in the chart that owns the domain. A part an entry leaves out is the one around it: a nested chart that states only a `color` draws its own marks in it over the domain around it, and the chart that owns the domain draws one legend entry per range its values are drawn in. A mark takes the nearest statement around it. The keys `discrete` and `continuous` give the color range of every unit that states none: `discrete` a palette for values that are not numbers, `continuous` a gradient for numbers. `discrete` never colors numbers; a column of numbers that wants a palette names itself ({ cyl: { color: Color.palette(...) } }). A unit has one domain in a scope, everything its marks occupy on any channel (a bar occupies 0 to its value, so a gradient over a field drawn as bars starts at 0). A chart that owns a unit's domain takes it over its own marks only, unless it states it, maps it onto the room it is given, and draws its own axis and legend for it. The render root owns every scale; nothing else does, so a glyph at a datum, a mosaic column or a chart with a `coord` shares the domain around it.",
          "default": "shared"
        },
        "effect": {
          "anyOf": [
            {
              "$ref": "#/$defs/Effect"
            },
            {
              "type": "array",
              "items": {
                "$ref": "#/$defs/Effect"
              },
              "minItems": 1
            }
          ],
          "description": "A filter over the whole figure, its axes, titles and legend included, drawn after layout so no box moves: an `Effect` strategy, or a list of them applied in order (`[Effect.roughen(), Effect.threshold()]`)."
        }
      },
      "description": "Chart-level options: chart(data, {...}) in JS, chart(data, **options) in Python."
    },
    "AxisDimsValue": {
      "anyOf": [
        {
          "$ref": "#/$defs/ChannelValue"
        },
        {
          "$ref": "#/$defs/AxisInterval"
        }
      ],
      "description": "A `dims` entry: a bare channel value (a position) or an interval. A channel value that is an object is tagged (`field(...)`, `datum(...)`), so an untagged object is an interval."
    },
    "Partition": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "second"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "minute"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "hour"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "day"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "weekday"
            },
            "start": {
              "enum": ["monday", "sunday"],
              "description": "The first day of a week. Monday is the ISO 8601 default.",
              "default": "monday"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "week"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            },
            "start": {
              "enum": ["monday", "sunday"],
              "description": "The first day of a week. Monday is the ISO 8601 default.",
              "default": "monday"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "month"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "quarter"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "year"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "step"
            },
            "size": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The width of each cell, in data units."
            }
          },
          "required": ["kind", "size"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "thresholds"
            },
            "thresholds": {
              "anyOf": [
                {
                  "type": "integer",
                  "minimum": 1
                },
                {
                  "type": "array",
                  "items": {
                    "type": "number"
                  },
                  "minItems": 1
                }
              ],
              "description": "A count: about that many cells, with the width a numeric axis with that many ticks would use, so the edges are round numbers. Or a list of edges: the cells end and start at them, with the domain's ends as the outer edges, and an edge outside the domain cuts nothing."
            }
          },
          "required": ["kind", "thresholds"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "quantiles"
            },
            "quantiles": {
              "anyOf": [
                {
                  "type": "integer",
                  "minimum": 1
                },
                {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/Number",
                    "exclusiveMinimum": 0,
                    "exclusiveMaximum": 1
                  },
                  "minItems": 1,
                  "uniqueItems": true
                }
              ],
              "description": "A count: that many cells, each holding about the same number of values. Or a list of distinct probabilities, each above 0 and below 1: the inner edges are the quantiles at them."
            }
          },
          "required": ["kind", "quantiles"]
        }
      ],
      "description": "The cells `field(x).bin(...)` cuts a field's line into: a Calendar value (Calendar.month, Calendar.hour({ every: 6 })), Binning.step(size), Binning.thresholds(countOrEdges) or Binning.quantiles(countOrProbabilities)."
    },
    "StructBinning": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "hex"
            },
            "radius": {
              "anyOf": [
                {
                  "type": "number",
                  "exclusiveMinimum": 0
                },
                {
                  "type": "object",
                  "properties": {
                    "x": {
                      "type": "number",
                      "exclusiveMinimum": 0,
                      "description": "The radius in units of the x field."
                    },
                    "y": {
                      "type": "number",
                      "exclusiveMinimum": 0,
                      "description": "The radius in units of the y field."
                    }
                  },
                  "required": ["x", "y"]
                }
              ],
              "description": "The distance from a hexagon's center to its corners, in data units. A number when both fields share a unit (longitude and latitude), or `{ x, y }`, one per field, when they do not (as in ggplot2's `binwidth = c(x, y)`)."
            }
          },
          "required": ["kind", "radius"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "voronoi"
            },
            "seeds": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": {}
              },
              "description": "The seed rows, with the same two fields as the key, such as weather stations for rain gauge readings. Pass the chart's own data to give each row its own cell."
            }
          },
          "required": ["kind", "seeds"]
        }
      ],
      "description": "The cells `struct({ x, y }).bin(...)` divides the plane of its two fields into: Binning.hex({ radius }) or Binning.voronoi({ seeds })."
    },
    "Effect": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "shadow"
            },
            "x": {
              "type": "number",
              "description": "How far right the shadow falls, in pixels.",
              "default": 0
            },
            "y": {
              "type": "number",
              "description": "How far down the shadow falls, in pixels.",
              "default": 2
            },
            "blur": {
              "type": "number",
              "minimum": 0,
              "description": "How soft the shadow is: the standard deviation of its Gaussian blur, in pixels.",
              "default": 4
            },
            "color": {
              "type": "string",
              "description": "The shadow's color, any CSS color, with its opacity.",
              "default": "rgba(0, 0, 0, 0.35)"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "blur"
            },
            "radius": {
              "type": "number",
              "minimum": 0,
              "description": "The standard deviation of the blur, in pixels."
            }
          },
          "required": ["kind", "radius"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "roughen"
            },
            "amount": {
              "type": "number",
              "minimum": 0,
              "description": "How far an edge moves at most, in pixels.",
              "default": 2
            },
            "scale": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "How long a wobble is, in pixels. A wobble much shorter than a letter tears small text.",
              "default": 12
            },
            "seed": {
              "type": "number",
              "description": "Seed of the noise, so a render is the same every time. Another seed wobbles differently.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "grain"
            },
            "amount": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 1,
              "description": "How dark the grain is, from 0 (none) to 1.",
              "default": 0.5
            },
            "scale": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "How large a speck is, in pixels.",
              "default": 1.5
            },
            "seed": {
              "type": "number",
              "description": "Seed of the noise, so a render is the same every time.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "threshold"
            },
            "spread": {
              "type": "number",
              "minimum": 0,
              "description": "How far the ink spreads before the cut: the standard deviation of a blur, in pixels.",
              "default": 0.5
            },
            "level": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 1,
              "description": "The coverage above which a pixel is ink, from 0 to 1. A lower level makes thicker strokes.",
              "default": 0.4
            },
            "jitter": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 1,
              "description": "How much the level varies over the figure by a slow noise, so some strokes come out heavier than their neighbors.",
              "default": 0.08
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "grayscale"
            },
            "amount": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 1,
              "description": "How far to gray, from 0 (unchanged) to 1 (all gray).",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "luminanceToAlpha"
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "How a mark's or a layer's drawing is filtered as one picture, after layout, so no box moves: the value of its `effect` option, alone or in a list applied in order. Each is drawn as an SVG `<filter>`. `luminanceToAlpha` turns a drawing into a mask shape."
    },
    "Tiling": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "squarify"
            },
            "ratio": {
              "$ref": "#/$defs/Number",
              "minimum": 1,
              "description": "Target tile aspect ratio: the longer side over the shorter side, at least 1 (orientation is not chosen). Omitted, d3's default, the golden ratio. 1 aims for square tiles, which suits one circle per leaf."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "slice"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "dice"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "binary"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "voronoi"
            },
            "seed": {
              "type": "number",
              "description": "Seed for the random starting positions of the sites, so a render is the same every time. Another seed draws other cells with the same areas.",
              "default": 0
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "How `tile` tiles its region: the value of its `tiling` option. The rectangular kinds (squarify, slice, dice, binary) are d3-hierarchy's tiling methods and need a rectangular region; voronoi tiles any convex region."
    },
    "Overlap": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "separate"
            },
            "padding": {
              "type": "number",
              "minimum": 0,
              "description": "Pixels kept between neighboring dots.",
              "default": 0
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "noise"
            },
            "randomness": {
              "enum": ["blue", "quasi", "uniform"],
              "description": "How offsets are drawn inside the outline: \"blue\" keeps each dot as far from its placed neighbors as it can, \"quasi\" spreads the dots by rank (fastest), \"uniform\" draws seeded uniform offsets.",
              "default": "blue"
            },
            "smoothing": {
              "anyOf": [
                {
                  "$ref": "#/$defs/Number",
                  "minimum": 0
                },
                {
                  "enum": ["silverman"]
                }
              ],
              "description": "The bandwidth of each dot's bell, in data units of the data axis: 0 is no smoothing beyond the dots' own size, Infinity is a flat band, and \"silverman\" computes it from the data.",
              "default": 0
            },
            "padding": {
              "type": "number",
              "minimum": 0,
              "description": "Pixels added to each dot's width when the outline is sized and, for \"blue\" randomness, when distances are compared.",
              "default": 0
            },
            "seed": {
              "type": "number",
              "description": "Seed for \"blue\" and \"uniform\" randomness, so a render is the same every time.",
              "default": 0
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "How `scatter` keeps its children clear of each other on the axis no field places: the value of its `overlap` option. Both kinds grow from the `alignment` line and move only that free axis."
    },
    "Curve": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "linear"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "step"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "monotone"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "smooth"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "catmullRom"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "bezier"
            },
            "bend": {
              "enum": ["auto", "x", "y"],
              "description": "The screen axis the curve runs along at its two ends: \"y\" is d3's `linkVertical`, \"x\" its `linkHorizontal`. \"auto\" picks, for each pair, the axis that separates the two points more (y on a tie). Omitted, it is the line's `dir`, or else the axis the line's flow runs along (a line over years spread on x), or else the axis its points spread over more. A `ribbon`'s edges run along its `dir`."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "orthogonal"
            },
            "bend": {
              "enum": ["auto", "x", "y"],
              "description": "The screen axis the elbow runs along at its two ends. It leaves the start along it, turns, crosses on the other axis, and turns again into the end along it. \"auto\" picks the axis that separates the two points more (y on a tie). Omitted, it is the line's `dir`, or else the axis the line's flow runs along (a line over years spread on x), or else the axis its points spread over more."
            },
            "turn": {
              "enum": ["start", "center", "end"],
              "description": "Where on the `bend` axis the elbow crosses: midway between the two points, or at the start's or the end's own coordinate, which leaves out the leg along `bend` at that end. \"start\" crosses first and then runs along to the end (d3 `curveStepBefore`), so the links out of one parent share their first leg; \"end\" runs along first and crosses last (d3 `curveStepAfter`).",
              "default": "center"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "arc"
            },
            "direction": {
              "enum": ["up", "down"],
              "description": "Which side the arc bulges toward.",
              "default": "up"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "perfectArrows"
            },
            "bow": {
              "$ref": "#/$defs/Number",
              "description": "Baseline curvature. 0 is a straight line.",
              "default": 0
            },
            "stretch": {
              "$ref": "#/$defs/Number",
              "description": "How much the bow grows as the endpoints get closer, and shrinks as they get farther apart.",
              "default": 0.25
            },
            "stretchMin": {
              "$ref": "#/$defs/Number",
              "description": "Distance in pixels below which stretch has its full effect.",
              "default": 50
            },
            "stretchMax": {
              "$ref": "#/$defs/Number",
              "description": "Distance in pixels above which stretch has no effect.",
              "default": 420
            },
            "padStart": {
              "$ref": "#/$defs/Number",
              "description": "Gap in pixels between the source box and the start of the arc.",
              "default": 0
            },
            "padEnd": {
              "$ref": "#/$defs/Number",
              "description": "Gap in pixels between the end of the arc and the target box.",
              "default": 20
            },
            "flip": {
              "type": "boolean",
              "description": "Flip which side the arc bows toward.",
              "default": false
            },
            "straights": {
              "type": "boolean",
              "description": "Allow a straight line when the endpoints are axis-aligned, instead of forcing a slight bow.",
              "default": true
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "How a path runs through its points: the value of the `curve` option of `line` and `ribbon`. `linear`, `step`, `monotone` and `smooth` are read over the parameter of the run, from the least to the most smooth; `catmullRom` is a shape on screen; `bezier`, `orthogonal`, `arc` and `perfectArrows` route each pair of neighboring points."
    },
    "Binning": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "step"
            },
            "size": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The width of each cell, in data units."
            }
          },
          "required": ["kind", "size"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "thresholds"
            },
            "thresholds": {
              "anyOf": [
                {
                  "type": "integer",
                  "minimum": 1
                },
                {
                  "type": "array",
                  "items": {
                    "type": "number"
                  },
                  "minItems": 1
                }
              ],
              "description": "A count: about that many cells, with the width a numeric axis with that many ticks would use, so the edges are round numbers. Or a list of edges: the cells end and start at them, with the domain's ends as the outer edges, and an edge outside the domain cuts nothing."
            }
          },
          "required": ["kind", "thresholds"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "quantiles"
            },
            "quantiles": {
              "anyOf": [
                {
                  "type": "integer",
                  "minimum": 1
                },
                {
                  "type": "array",
                  "items": {
                    "$ref": "#/$defs/Number",
                    "exclusiveMinimum": 0,
                    "exclusiveMaximum": 1
                  },
                  "minItems": 1,
                  "uniqueItems": true
                }
              ],
              "description": "A count: that many cells, each holding about the same number of values. Or a list of distinct probabilities, each above 0 and below 1: the inner edges are the quantiles at them."
            }
          },
          "required": ["kind", "quantiles"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "hex"
            },
            "radius": {
              "anyOf": [
                {
                  "type": "number",
                  "exclusiveMinimum": 0
                },
                {
                  "type": "object",
                  "properties": {
                    "x": {
                      "type": "number",
                      "exclusiveMinimum": 0,
                      "description": "The radius in units of the x field."
                    },
                    "y": {
                      "type": "number",
                      "exclusiveMinimum": 0,
                      "description": "The radius in units of the y field."
                    }
                  },
                  "required": ["x", "y"]
                }
              ],
              "description": "The distance from a hexagon's center to its corners, in data units. A number when both fields share a unit (longitude and latitude), or `{ x, y }`, one per field, when they do not (as in ggplot2's `binwidth = c(x, y)`)."
            }
          },
          "required": ["kind", "radius"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "voronoi"
            },
            "seeds": {
              "type": "array",
              "items": {
                "type": "object",
                "additionalProperties": {}
              },
              "description": "The seed rows, with the same two fields as the key, such as weather stations for rain gauge readings. Pass the chart's own data to give each row its own cell."
            }
          },
          "required": ["kind", "seeds"]
        }
      ],
      "description": "The cells a key is binned into. `step`, `thresholds` and `quantiles` cut the line of one field into intervals: the value of `field(x).bin(...)`. `hex` and `voronoi` divide the plane of two fields into polygons: the value of `struct({ x, y }).bin(...)`. Each kind makes cells that do not overlap, and puts each row in the cell its value falls in."
    },
    "Calendar": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "second"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "minute"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "hour"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "day"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "weekday"
            },
            "start": {
              "enum": ["monday", "sunday"],
              "description": "The first day of a week. Monday is the ISO 8601 default.",
              "default": "monday"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "week"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            },
            "start": {
              "enum": ["monday", "sunday"],
              "description": "The first day of a week. Monday is the ISO 8601 default.",
              "default": "monday"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "month"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "quarter"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "year"
            },
            "every": {
              "type": "integer",
              "minimum": 1,
              "description": "How many units one cell spans, a whole number: 3 on a month is cells of 3 months. Steps count from the level above.",
              "default": 1
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "Partitions of the time line into calendar cells, one kind per level: the value of `field(x).bin(...)` over a time column, and an entry of an axis's `levels`."
    },
    "Shape": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "box"
            },
            "rx": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "description": "Corner radius in pixels, x. Default: `ry`, or 2 when neither is given."
            },
            "ry": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "description": "Corner radius in pixels, y. Default: `rx`, or 2 when neither is given."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "oval"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "fillet"
            },
            "radius": {
              "type": "number",
              "minimum": 0,
              "description": "The radius of the closing disc, in pixels: the radius of every concave arc. 0 is the padded union; a large radius nears the padded convex hull. Default: `padding`, so an inside corner is as round as an outside one."
            },
            "neck": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 1,
              "description": "The width of each link between two pieces, as a share of the padded members it joins, from 0 (no links: pieces nearer than 2 · `radius` stay apart) to 1 (a link as wide as the members).",
              "default": 0.5
            },
            "holes": {
              "type": "boolean",
              "description": "Whether a gap the outline closes around stays a hole. Off, every hole is filled.",
              "default": false
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "blob"
            },
            "convexity": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 2,
              "description": "How much of each gap between members is filled, from 0 (the spanning tree of tubes alone) to 1 (the padded convex hull) to 2 (the oval, as `Shape.oval()`). Between 0 and 1, every pocket between the tree and the hull fills that share of its own area; between 1 and 2, the hull rounds toward the oval.",
              "default": 0.5
            },
            "connection": {
              "$ref": "#/$defs/Number",
              "minimum": 0,
              "maximum": 1,
              "description": "The share of the links between members that are kept, the strongest first, from 0 (only members whose padding touches are one piece) to 1 (one piece). The links come from a minimum spanning tree in HDBSCAN's mutual reachability, so a dense group stays one piece longest. Each piece is filled on its own; the outline changes only where `connection` keeps or cuts a link.",
              "default": 1
            },
            "neck": {
              "$ref": "#/$defs/Number",
              "exclusiveMinimum": 0,
              "maximum": 1,
              "description": "The width of each link between members, as a share of the padded members it joins, above 0 and at most 1. 1 is a link as wide as the members (no neck). 0 is not allowed: a link would have no width.",
              "default": 1
            },
            "holes": {
              "type": "boolean",
              "description": "Whether a gap left open inside the silhouette stays a hole. Off, every hole is filled, as `allow_holes` in PostGIS and Shapely.",
              "default": false
            },
            "separate": {
              "type": "boolean",
              "description": "With `connection` below 1, whether the pieces keep apart. Off, each piece is filled on its own and two may overlap (a piece wholly inside another is dropped). On, each piece avoids the set's other pieces as it avoids `avoiding`: its outline stays `clearance` away from their padded members and links (not from their fill, so at `convexity` above 0 two outlines may still meet in a bay between them).",
              "default": false
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "The outline `enclose` draws around its members: the value of its `shape` option. `padding` and the paint stay on `enclose`."
    },
    "Placement": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "around"
            },
            "directions": {
              "type": "array",
              "items": {
                "enum": [
                  "top-right",
                  "top-left",
                  "bottom-right",
                  "bottom-left",
                  "right",
                  "left",
                  "top",
                  "bottom"
                ]
              },
              "description": "The directions to try, in order.",
              "default": [
                "top-right",
                "top-left",
                "bottom-right",
                "bottom-left",
                "right",
                "left",
                "top",
                "bottom"
              ]
            },
            "side": {
              "anyOf": [
                {
                  "enum": ["outset", "inset"]
                },
                {
                  "type": "array",
                  "items": {
                    "enum": ["outset", "inset"]
                  }
                }
              ],
              "description": "Outside the outline (\"outset\") or inside it (\"inset\"), or a list tried in order at each direction: [\"outset\", \"inset\"] with directions [\"top\"] puts a bar's value above it, or inside its top when there is no room above.",
              "default": "outset"
            },
            "offset": {
              "type": "number",
              "description": "Pixels between the outline and the label. Default: the label's `offset`, or 3."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "along"
            },
            "at": {
              "anyOf": [
                {
                  "$ref": "#/$defs/Number",
                  "minimum": 0,
                  "maximum": 1
                },
                {
                  "enum": [
                    "start",
                    "middle",
                    "end",
                    "x-min",
                    "x-max",
                    "y-min",
                    "y-max"
                  ]
                }
              ],
              "description": "Where along the outline: a fraction of its length, 0 to 1 (the label is centered there); \"start\" or \"end\" (the label's start or end is flush with the path's); \"middle\"; or an edge of a box, \"x-min\", \"x-max\", \"y-min\" or \"y-max\", named by axis in the mark's own frame (the label stays within that edge, or is hidden).",
              "default": "middle"
            },
            "side": {
              "anyOf": [
                {
                  "enum": [
                    "on",
                    "above",
                    "below",
                    "left",
                    "right",
                    "inset",
                    "outset"
                  ]
                },
                {
                  "type": "array",
                  "items": {
                    "enum": [
                      "on",
                      "above",
                      "below",
                      "left",
                      "right",
                      "inset",
                      "outset"
                    ]
                  }
                }
              ],
              "description": "Which side of the outline: \"on\" straddles it. On an open path, \"above\" and \"below\" are the screen's (a stretch steeper than about 75 degrees has neither, so it gives no spot), and \"left\" and \"right\" are the path's own, of its direction of travel. On a closed outline, \"inset\" and \"outset\" are inside and outside. A list is tried in order at each spot.",
              "default": "on"
            },
            "orient": {
              "enum": ["horizontal", "sloped"],
              "description": "\"horizontal\" keeps the label level. \"sloped\" turns it to the chord of the outline across the label's width, kept upright, and skips a spot where the outline bends away from the chord by more than about a third of the text's height, so it suits smooth lines.",
              "default": "horizontal"
            },
            "offset": {
              "type": "number",
              "description": "Pixels between the outline and the label. Default: the label's `offset`, or 3."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "start"
            },
            "offset": {
              "type": "number",
              "description": "Pixels between the outline and the label. Default: the label's `offset`, or 4."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "end"
            },
            "offset": {
              "type": "number",
              "description": "Pixels between the outline and the label. Default: the label's `offset`, or 4."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "interior"
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "Where a label goes on the mark it labels: the value of `.label()`'s `placement` option, beside the position strings. Each kind reads one kind of geometry from the mark's outline and proposes spots in order. The labels of one `.label()` call take, in data order, their first spot that covers no labeled mark, no label already placed and no node in `avoiding`; a label with no free spot is hidden."
    },
    "Legend": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "swatches"
            },
            "dir": {
              "enum": ["x", "y"],
              "description": "The direction the items are laid out in: \"y\", a column, or \"x\", a row. Omitted, along the legend block: a column beside the plot, a row above or below it."
            },
            "title": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "const": false
                }
              ],
              "description": "A line of text above the legend, or false for none. Omitted, none."
            },
            "mark": {
              "$ref": "#/$defs/MarkIR",
              "description": "The sample each item is drawn with: a mark over one row of `domain(field)`, which paints itself by the field. Omitted, the plot's own mark, 10 pixels tall: if every mark the field's scale paints is a circle, a circle, and if every one is a line, a short line, painted where the plot's marks are (a `fill` or a `stroke`) and in the fixed style they share (a stroke's width and dash, an opacity, a pattern). For any other mark, or marks of two kinds, a square."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "ramp"
            },
            "dir": {
              "enum": ["x", "y"],
              "description": "The direction the strip runs: \"y\", up the screen with its ticks on its right, or \"x\", along it with its ticks below.",
              "default": "y"
            },
            "title": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "const": false
                }
              ],
              "description": "A line of text above the legend, or false for none. Omitted, none."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "bracket"
            },
            "title": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "const": false
                }
              ],
              "description": "A line of text above the amount, or false for the amount alone. Omitted, the measure's name follows the amount, as in \"2000 count\"."
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "What a field's legend is: the value of the `legend` part of the field's `scales` entry. Each member is an ordinary chart over the field's scale, made once the render has fixed the scale, so it reads the scale and adds nothing to it. Omitted, the member the field's scale draws by default: `ramp` for a gradient, `swatches` for any other color scale, and `bracket` for a length with no origin."
    },
    "Baseline": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "start"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "end"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "middle"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "wiggle"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "at"
            },
            "part": {
              "anyOf": [
                {
                  "type": "string"
                },
                {
                  "$ref": "#/$defs/Number"
                }
              ],
              "description": "The part: a value of the `by` column in a flow, or a child index in the combinator form."
            },
            "point": {
              "anyOf": [
                {
                  "$ref": "#/$defs/Number",
                  "minimum": 0,
                  "maximum": 1
                },
                {
                  "enum": ["start", "middle", "end", "baseline"]
                }
              ],
              "description": "Where on the part: a fraction of the way from its tail to its head (0 is its tail, 1 its head), or one of its anchors, \"start\", \"middle\", \"end\" or \"baseline\" (its own 0: a bar's tail, or the baseline of a nested spread or stack)."
            }
          },
          "required": ["kind", "part", "point"]
        }
      ],
      "description": "Where a stack or a spread puts its own 0, the point its parent lines up with other baselines: the value of the `baseline` option of `stack` and `spread`. On a spread the start is its first child's start, the end its last child's end, and the gaps between children are part of the way; a spread's baseline only places it. For a stack, the parts are laid end to end from the start of the stack (the first part's tail) to its end (the last part's head), and the baseline is a place on that chain. With `start`, `end` and `at`, the stack's 0 is data 0, and a position on its axis is an amount from 0. With `middle` and `wiggle` it is not: a position on the stack's axis is no amount, and its axis shows only differences. The 0 is still the stack's baseline, which its parent lines up."
    },
    "Font": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "styles"
            },
            "styles": {
              "type": "object",
              "additionalProperties": {
                "$ref": "#/$defs/FontSpec"
              },
              "description": "The fonts by value, and `base`."
            }
          },
          "required": ["kind", "styles"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "modular"
            },
            "size": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The size of the value 0, or of the first level, in pixels."
            },
            "ratio": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "How much each step is times the step before: below 1 shrinks, above 1 grows."
            },
            "min": {
              "type": "number",
              "minimum": 0,
              "description": "The smallest size, in pixels. Omitted, no floor."
            }
          },
          "required": ["kind", "size", "ratio"]
        }
      ],
      "description": "The fonts a unit's values are drawn in: the value of a `scales` entry's `font`. `styles` is a table of named fonts for a unit of levels (TextStyle's caption, label, dataLabel, body, subtitle, title); `modular` is a rule for a numeric or ordered field of unknown depth."
    },
    "Slack": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "start"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "center"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "end"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "even"
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "Where the room a row does not need goes: the value of `spread`'s `slack` option."
    },
    "Cost": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "overflow"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "overlap"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "shrink"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "rows"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "badness"
            },
            "ideal": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The size a loose gap would like to be, in pixels."
            }
          },
          "required": ["kind", "ideal"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "depth"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "height"
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "One term of `minimize`: what a `bestFit` or a `wrap` in a chart or a layer is charged for. The terms are compared in order."
    },
    "Spacing": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "box"
            },
            "gap": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/Length"
                }
              ],
              "description": "The gap between facing edges, in pixels. A negative gap overlaps the children. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
            }
          },
          "required": ["kind", "gap"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "pitch"
            },
            "distance": {
              "anyOf": [
                {
                  "type": "number"
                },
                {
                  "$ref": "#/$defs/Length"
                }
              ],
              "description": "The distance between the points, in pixels. Also `percent(n)`, n percent of the room it is laid out in (its parent's, or the canvas), or `fr(k)`, k shares of the room its nearest scope divides."
            },
            "at": {
              "enum": ["start", "middle", "end", "baseline"],
              "description": "The point on each child: the start of its box, its middle, the end of its box, or its baseline (its local 0). \"middle\" is center to center.",
              "default": "baseline"
            }
          },
          "required": ["kind", "distance"]
        }
      ],
      "description": "How far apart `spread` sets its neighbors along `dir`: the value of its `spacing` option, beside a bare amount, which is `Spacing.box(amount)`. Also the `spacing` of `Constraint.distribute`."
    },
    "Pattern": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "lines"
            },
            "angle": {
              "type": "number",
              "description": "The direction of the lines, in degrees counterclockwise from horizontal: 45 draws `/`, 0 horizontal lines, 90 vertical ones.",
              "default": 45
            },
            "gap": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "Pixels from one line or dot to the next, center to center.",
              "default": 6
            },
            "width": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The width of each line, in pixels.",
              "default": 1
            },
            "color": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color of what the pattern draws, or a field name, read from the rows of the mark it paints and mapped through the color scale.",
              "default": "black"
            },
            "background": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color under the unit, over each whole tile, or a field name. Default none: the shape shows what is under it between the copies. A label on the shape picks its color against it."
            },
            "anchor": {
              "enum": ["page", "box"],
              "description": "\"page\" starts the tiles at the page's origin, so the pattern runs unbroken across neighboring shapes that share it; \"box\" starts them at the corner of the box the shape draws (inside its `inset`); under a coordinate transform, at the corner of that box's bounds on the page, which for a wedge or a band bounds the whole shape.",
              "default": "page"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "cross"
            },
            "angle": {
              "type": "number",
              "description": "The direction of the lines, in degrees counterclockwise from horizontal: 45 draws `/`, 0 horizontal lines, 90 vertical ones.",
              "default": 45
            },
            "gap": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "Pixels from one line or dot to the next, center to center.",
              "default": 6
            },
            "width": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The width of each line, in pixels.",
              "default": 1
            },
            "color": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color of what the pattern draws, or a field name, read from the rows of the mark it paints and mapped through the color scale.",
              "default": "black"
            },
            "background": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color under the unit, over each whole tile, or a field name. Default none: the shape shows what is under it between the copies. A label on the shape picks its color against it."
            },
            "anchor": {
              "enum": ["page", "box"],
              "description": "\"page\" starts the tiles at the page's origin, so the pattern runs unbroken across neighboring shapes that share it; \"box\" starts them at the corner of the box the shape draws (inside its `inset`); under a coordinate transform, at the corner of that box's bounds on the page, which for a wedge or a band bounds the whole shape.",
              "default": "page"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "dots"
            },
            "gap": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "Pixels from one line or dot to the next, center to center.",
              "default": 6
            },
            "r": {
              "type": "number",
              "exclusiveMinimum": 0,
              "description": "The radius of each dot, in pixels.",
              "default": 1
            },
            "color": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color of what the pattern draws, or a field name, read from the rows of the mark it paints and mapped through the color scale.",
              "default": "black"
            },
            "background": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color under the unit, over each whole tile, or a field name. Default none: the shape shows what is under it between the copies. A label on the shape picks its color against it."
            },
            "anchor": {
              "enum": ["page", "box"],
              "description": "\"page\" starts the tiles at the page's origin, so the pattern runs unbroken across neighboring shapes that share it; \"box\" starts them at the corner of the box the shape draws (inside its `inset`); under a coordinate transform, at the corner of that box's bounds on the page, which for a wedge or a band bounds the whole shape.",
              "default": "page"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "solid"
            },
            "color": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color of what the pattern draws, or a field name, read from the rows of the mark it paints and mapped through the color scale.",
              "default": "black"
            },
            "background": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color under the unit, over each whole tile, or a field name. Default none: the shape shows what is under it between the copies. A label on the shape picks its color against it."
            },
            "anchor": {
              "enum": ["page", "box"],
              "description": "\"page\" starts the tiles at the page's origin, so the pattern runs unbroken across neighboring shapes that share it; \"box\" starts them at the corner of the box the shape draws (inside its `inset`); under a coordinate transform, at the corner of that box's bounds on the page, which for a wedge or a band bounds the whole shape.",
              "default": "page"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "repeat"
            },
            "unit": {
              "$ref": "#/$defs/MarkIR",
              "description": "The mark to repeat. A field it reads is read from the rows of the mark the pattern paints."
            },
            "spacing": {
              "anyOf": [
                {
                  "type": "number",
                  "minimum": 0
                },
                {
                  "type": "array",
                  "minItems": 2,
                  "maxItems": 2,
                  "prefixItems": [
                    {
                      "type": "number",
                      "minimum": 0
                    },
                    {
                      "type": "number",
                      "minimum": 0
                    }
                  ]
                }
              ],
              "description": "Pixels between neighboring copies: one number for both axes, or `[x, y]`.",
              "default": 0
            },
            "angle": {
              "type": "number",
              "description": "Degrees the whole repeat is turned, counterclockwise.",
              "default": 0
            },
            "background": {
              "$ref": "#/$defs/ChannelValue",
              "description": "The color under the unit, over each whole tile, or a field name. Default none: the shape shows what is under it between the copies. A label on the shape picks its color against it."
            },
            "anchor": {
              "enum": ["page", "box"],
              "description": "\"page\" starts the tiles at the page's origin, so the pattern runs unbroken across neighboring shapes that share it; \"box\" starts them at the corner of the box the shape draws (inside its `inset`); under a coordinate transform, at the corner of that box's bounds on the page, which for a wedge or a band bounds the whole shape.",
              "default": "page"
            }
          },
          "required": ["kind", "unit"]
        }
      ],
      "description": "A paint that repeats a picture, the unit, across the shape it fills or strokes: the value `fill` and `stroke` take beside a color, and a value a `Color.palette` may hold. `repeat` repeats any mark but text; `lines`, `cross`, `dots` and `solid` are named cases of it. A pattern is anchored to the page by default, so it runs unbroken across neighboring shapes that share it, and it is not bent by a coordinate transform."
    },
    "Merge": {
      "anyOf": [
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "sum"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "max"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "min"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "first"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "last"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "constant"
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "mean"
            },
            "weight": {
              "type": "string",
              "description": "A value column of the same table to weight each entry by."
            }
          },
          "required": ["kind"]
        },
        {
          "type": "object",
          "properties": {
            "kind": {
              "const": "none"
            },
            "reason": {
              "enum": ["overlapping", "holistic"],
              "description": "Why, for the error: \"overlapping\", the same things are in more than one cell; \"holistic\", the combination needs the raw rows, as a median or a count of distinct values does."
            }
          },
          "required": ["kind"]
        }
      ],
      "description": "How the entries of a value column from two cells of a key combine: the value of a `typed` value's `merge` option, one Merge for every key or a record of them by key name. A key the record does not name sums."
    }
  }
}
```
