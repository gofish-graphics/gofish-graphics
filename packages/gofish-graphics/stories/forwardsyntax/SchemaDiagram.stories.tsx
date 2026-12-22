import type { Meta, StoryObj } from "@storybook/html";
import { initializeContainer } from "../helper";
import {
  chart,
  spread,
  flow,
  resolve,
  selectAll,
  rect,
  line,
  Curve,
} from "../../src/lib";

const meta: Meta = { title: "Forward Syntax/Schema Diagram" };
export default meta;

// A shop's tables, each { table, depth, columns: [name, type] }.
const tables = [
  {
    table: "payments",
    depth: 0,
    columns: [
      ["id", "int"],
      ["order_id", "int"],
      ["amount", "decimal"],
      ["paid_at", "timestamp"],
    ],
  },
  {
    table: "order_items",
    depth: 0,
    columns: [
      ["id", "int"],
      ["order_id", "int"],
      ["product_id", "int"],
      ["quantity", "int"],
      ["unit_price", "decimal"],
    ],
  },
  {
    table: "orders",
    depth: 1,
    columns: [
      ["id", "int"],
      ["customer_id", "int"],
      ["status", "text"],
      ["ordered_at", "timestamp"],
    ],
  },
  {
    table: "products",
    depth: 1,
    columns: [
      ["id", "int"],
      ["category_id", "int"],
      ["name", "text"],
      ["price", "decimal"],
    ],
  },
  {
    table: "customers",
    depth: 2,
    columns: [
      ["id", "int"],
      ["name", "text"],
      ["email", "text"],
      ["city", "text"],
    ],
  },
  {
    table: "categories",
    depth: 2,
    columns: [
      ["id", "int"],
      ["name", "text"],
    ],
  },
];

// One row per column: { key, table, depth, column, type }.
const columns = tables.flatMap(({ table, depth, columns }) =>
  columns.map(([column, type]) => ({
    key: `${table}.${column}`,
    table,
    depth,
    column,
    type,
  }))
);

const foreignKeys = [
  { from: "payments.order_id", to: "orders.id" },
  { from: "order_items.order_id", to: "orders.id" },
  { from: "order_items.product_id", to: "products.id" },
  { from: "orders.customer_id", to: "customers.id" },
  { from: "products.category_id", to: "categories.id" },
];

export const Shop: StoryObj = {
  tags: ["gallery"],
  parameters: {
    gallery: {
      title: "Database Schema",
      description:
        "The six tables of a shop's database, with a curve from each foreign key to the primary key it refers to.",
    },
  },
  render: () => {
    const container = initializeContainer();

    const header = rect({ w: 190, h: 30, fill: "#33475b" }).label("table", {
      placement: "inset-left",
      offset: 12,
      font: { size: 14, weight: 600 },
    });
    const row = rect({ w: 190, h: 26, fill: "#eef2f6" })
      .anchors({
        in: flow().anchor({ at: "x-start", alignment: "middle" }),
        out: flow().anchor({ at: "x-end", alignment: "middle" }),
      })
      .label("column", { placement: "inset-left", offset: 12, font: { size: 13 } })
      .label("type", {
        placement: "inset-right",
        offset: 12,
        font: { size: 12 },
        color: "#8291a1",
      })
      .name("columns");

    chart(columns, { axes: false })
      .flow(
        spread({ by: "depth", dir: "x", spacing: 110, alignment: "middle" }),
        spread({ by: "table", dir: "y", spacing: 36 })
      )
      .mark(
        spread({ dir: "y", spacing: 1 }, [
          header,
          chart({ axes: false })
            .flow(spread({ by: "column", dir: "y", spacing: 1 }))
            .mark(row),
        ])
      )
      .layer(
        chart(foreignKeys)
          .flow(
            resolve(["from"], { from: selectAll("columns"), anchors: "out", key: "key" }),
            resolve(["to"], { from: selectAll("columns"), anchors: "in", key: "key" })
          )
          .mark(
            line({
              from: "from",
              to: "to",
              curve: Curve.bezier(),
              stroke: "#e07a3f",
              strokeWidth: 2,
            })
          )
      )
      .render(container, { w: 800, h: 340 });

    return container;
  },
};
