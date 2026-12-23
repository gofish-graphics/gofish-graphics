/**
 * Apple's income statement for fiscal 2024 (the twelve months ended September
 * 28, 2024), in millions of US dollars, as a sankey's nodes and links.
 *
 * Source: Apple Inc., "Condensed Consolidated Statements of Operations",
 * fourth quarter of fiscal 2024.
 * https://www.apple.com/newsroom/pdfs/fy2024-q4/FY24_Q4_Consolidated_Financial_Statements.pdf
 *
 * Each node is a line of the statement, with the column it is drawn in. The
 * nodes of a column, and the links, are listed from top to bottom. Apple adds
 * "Other income/(expense), net" (269) to its operating income to get its income
 * before tax, so it is a node too, and what flows into a node flows out of it.
 */
export const incomeNodes = [
  { name: "iPhone", depth: 0, kind: "revenue", value: 201183 },
  { name: "Mac", depth: 0, kind: "revenue", value: 29984 },
  { name: "iPad", depth: 0, kind: "revenue", value: 26694 },
  { name: "Wearables & home", depth: 0, kind: "revenue", value: 37005 },
  { name: "Services", depth: 0, kind: "revenue", value: 96169 },
  { name: "Net sales", depth: 1, kind: "revenue", value: 391035 },
  { name: "Gross margin", depth: 2, kind: "profit", value: 180683 },
  { name: "Cost of sales", depth: 2, kind: "cost", value: 210352 },
  { name: "Other income", depth: 3, kind: "profit", value: 269 },
  { name: "Operating income", depth: 3, kind: "profit", value: 123216 },
  { name: "R&D", depth: 3, kind: "cost", value: 31370 },
  { name: "Selling & admin", depth: 3, kind: "cost", value: 26097 },
  { name: "Income before tax", depth: 4, kind: "profit", value: 123485 },
  { name: "Net income", depth: 5, kind: "profit", value: 93736 },
  { name: "Income tax", depth: 5, kind: "cost", value: 29749 },
];

const links = [
  { source: "iPhone", target: "Net sales", value: 201183 },
  { source: "Mac", target: "Net sales", value: 29984 },
  { source: "iPad", target: "Net sales", value: 26694 },
  { source: "Wearables & home", target: "Net sales", value: 37005 },
  { source: "Services", target: "Net sales", value: 96169 },
  { source: "Net sales", target: "Gross margin", value: 180683 },
  { source: "Net sales", target: "Cost of sales", value: 210352 },
  { source: "Other income", target: "Income before tax", value: 269 },
  { source: "Gross margin", target: "Operating income", value: 123216 },
  { source: "Gross margin", target: "R&D", value: 31370 },
  { source: "Gross margin", target: "Selling & admin", value: 26097 },
  { source: "Operating income", target: "Income before tax", value: 123216 },
  { source: "Income before tax", target: "Net income", value: 93736 },
  { source: "Income before tax", target: "Income tax", value: 29749 },
];

/** The flows, each with an id and the kind of the line it flows to. */
export const incomeLinks = links.map((l) => ({
  id: `${l.source} to ${l.target}`,
  ...l,
  kind: incomeNodes.find((n) => n.name === l.target)!.kind,
}));
