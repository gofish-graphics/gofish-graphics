/**
 * Hand-written JSON Schema for the GoFish Display List IR.
 *
 * Structural mirror of the TS types in `schema.ts` and the runtime checks in
 * `validate.ts` — the three must agree. This is the wire artifact consumed by
 * external tooling / language servers / cross-runtime hosts.
 */
import { ATTRIBUTE_NAME, FILTER_PRIMITIVE_TAGS } from "./schema.js";

const STYLE = {
  type: "object",
  additionalProperties: false,
  properties: {
    fill: { $ref: "#/$defs/Paint" },
    stroke: { $ref: "#/$defs/Paint" },
    strokeWidth: { type: "number" },
    opacity: { type: "number" },
    fillOpacity: { type: "number" },
    mixBlendMode: { type: "string" },
    strokeDasharray: { type: "string" },
    paintOrder: { type: "string" },
    strokeLinejoin: { type: "string" },
    pointerEvents: { const: "none" },
  },
} as const;

const BBOX = {
  type: "object",
  required: ["x", "y", "w", "h"],
  additionalProperties: false,
  properties: {
    x: { type: "number" },
    y: { type: "number" },
    w: { type: "number" },
    h: { type: "number" },
  },
} as const;

const BASE_PROPS = {
  style: { $ref: "#/$defs/Style" },
  datum: {
    anyOf: [{ type: "object" }, { type: "array", items: { type: "object" } }],
  },
  role: { enum: ["node", "overlay"] },
  id: { type: "string" },
  title: { type: "string" },
} as const;

export const DISPLAY_LIST_JSON_SCHEMA = {
  $schema: "https://json-schema.org/draft/2020-12/schema",
  $id: "https://gofish.graphics/schema/display-list/v0.json",
  title: "GoFish Display List IR",
  description:
    "Viewport-baked, backend-agnostic list of positioned primitives — the output of GoFish's layout pass, just before backend emission.",
  type: "object",
  required: ["irVersion", "ir", "viewport", "items"],
  additionalProperties: false,
  properties: {
    irVersion: { const: 0 },
    ir: { const: "gofish-display-list" },
    $schema: { type: "string" },
    viewport: {
      type: "object",
      required: ["w", "h"],
      additionalProperties: false,
      properties: { w: { type: "number" }, h: { type: "number" } },
    },
    items: { type: "array", items: { $ref: "#/$defs/DisplayItem" } },
  },
  $defs: {
    Style: STYLE,
    Paint: {
      anyOf: [{ type: "string" }, { $ref: "#/$defs/PatternPaint" }],
    },
    PatternPaint: {
      type: "object",
      required: ["kind", "unit", "w", "h", "origin"],
      additionalProperties: false,
      properties: {
        kind: { const: "pattern" },
        unit: { type: "array", items: { $ref: "#/$defs/DisplayItem" } },
        w: { type: "number", exclusiveMinimum: 0 },
        h: { type: "number", exclusiveMinimum: 0 },
        origin: {
          type: "array",
          items: { type: "number" },
          minItems: 2,
          maxItems: 2,
        },
        angle: { type: "number" },
        background: { type: "string" },
      },
    },
    DisplayItem: {
      oneOf: [
        { $ref: "#/$defs/RectItem" },
        { $ref: "#/$defs/EllipseItem" },
        { $ref: "#/$defs/PathItem" },
        { $ref: "#/$defs/TextItem" },
        { $ref: "#/$defs/ImageItem" },
        { $ref: "#/$defs/GroupItem" },
        { $ref: "#/$defs/CompositeItem" },
      ],
    },
    GroupItem: {
      type: "object",
      required: ["kind", "transform", "children"],
      additionalProperties: false,
      properties: {
        kind: { const: "group" },
        transform: {
          type: "object",
          additionalProperties: false,
          properties: {
            translate: { type: "array", items: { type: "number" } },
            scale: { type: "array", items: { type: "number" } },
          },
        },
        filter: {
          oneOf: [
            {
              type: "object",
              required: ["kind", "value"],
              additionalProperties: false,
              properties: {
                kind: { const: "css" },
                value: { type: "string" },
              },
            },
            {
              type: "object",
              required: ["kind", "region", "primitives"],
              additionalProperties: false,
              properties: {
                kind: { const: "svg" },
                region: {
                  type: "object",
                  required: ["x", "y", "w", "h"],
                  additionalProperties: false,
                  properties: {
                    x: { type: "number" },
                    y: { type: "number" },
                    w: { type: "number" },
                    h: { type: "number" },
                  },
                },
                primitives: {
                  type: "array",
                  items: { $ref: "#/$defs/FilterPrimitive" },
                },
              },
            },
          ],
        },
        children: { type: "array", items: { $ref: "#/$defs/DisplayItem" } },
        ...BASE_PROPS,
      },
    },
    FilterPrimitive: {
      type: "object",
      required: ["tag"],
      additionalProperties: false,
      properties: {
        tag: { enum: [...FILTER_PRIMITIVE_TAGS] },
        attrs: {
          type: "object",
          propertyNames: { pattern: ATTRIBUTE_NAME.source },
          additionalProperties: { type: ["string", "number"] },
        },
        children: {
          type: "array",
          items: { $ref: "#/$defs/FilterPrimitive" },
        },
      },
    },
    RectItem: {
      type: "object",
      required: ["kind", "x", "y", "w", "h"],
      additionalProperties: false,
      properties: {
        kind: { const: "rect" },
        x: { type: "number" },
        y: { type: "number" },
        w: { type: "number" },
        h: { type: "number" },
        rx: { type: "number" },
        ry: { type: "number" },
        ...BASE_PROPS,
      },
    },
    EllipseItem: {
      type: "object",
      required: ["kind", "cx", "cy", "rx", "ry"],
      additionalProperties: false,
      properties: {
        kind: { const: "ellipse" },
        cx: { type: "number" },
        cy: { type: "number" },
        rx: { type: "number" },
        ry: { type: "number" },
        ...BASE_PROPS,
      },
    },
    PathItem: {
      type: "object",
      required: ["kind", "d"],
      additionalProperties: false,
      properties: {
        kind: { const: "path" },
        d: { type: "string" },
        ...BASE_PROPS,
      },
    },
    TextItem: {
      type: "object",
      required: ["kind", "x", "y", "text"],
      additionalProperties: false,
      properties: {
        kind: { const: "text" },
        x: { type: "number" },
        y: { type: "number" },
        text: { type: "string" },
        fontSize: { type: "number" },
        fontFamily: { type: "string" },
        fontStyle: { type: "string" },
        fontWeight: { type: ["number", "string"] },
        textAnchor: { enum: ["start", "middle", "end"] },
        dominantBaseline: {
          enum: ["auto", "central", "middle", "hanging", "mathematical"],
        },
        rotate: { type: "number" },
        ...BASE_PROPS,
      },
    },
    ImageItem: {
      type: "object",
      required: ["kind", "x", "y", "w", "h", "href"],
      additionalProperties: false,
      properties: {
        kind: { const: "image" },
        x: { type: "number" },
        y: { type: "number" },
        w: { type: "number" },
        h: { type: "number" },
        href: { type: "string" },
        preserveAspectRatio: { type: "string" },
        ...BASE_PROPS,
      },
    },
    CompositeItem: {
      type: "object",
      required: ["kind", "operator", "bbox", "operands"],
      additionalProperties: false,
      properties: {
        kind: { const: "composite" },
        operator: {
          enum: ["union", "intersect", "subtract", "exclude", "atop"],
        },
        blendMode: { type: "string" },
        bbox: BBOX,
        operands: {
          type: "array",
          items: {
            type: "object",
            required: ["paint"],
            additionalProperties: false,
            properties: {
              paint: { type: "array", items: { $ref: "#/$defs/DisplayItem" } },
              shape: { type: "array", items: { $ref: "#/$defs/DisplayItem" } },
            },
          },
        },
        fill: { type: "array", items: { $ref: "#/$defs/DisplayItem" } },
        ...BASE_PROPS,
      },
    },
  },
} as const;
