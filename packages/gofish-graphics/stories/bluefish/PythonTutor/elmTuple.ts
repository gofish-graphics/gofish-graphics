import {
  Constraint,
  createMark,
  createName,
  layer,
  rect,
  text,
} from "../../../src/lib";

const fontFamily = "verdana, arial, helvetica, sans-serif";

export interface ElmTupleProps {
  tupleIndex: string;
  tupleData?: string;
}

export const elmTuple = createMark(
  ({ tupleIndex, tupleData }: ElmTupleProps) => {
    const valTag = createName("val");
    return layer([
      rect({
        h: 60,
        w: 70,
        fill: "#ffffc6",
        stroke: "gray",
        strokeWidth: 1,
      }).name("box"),
      text({
        font: { size: 16, family: fontFamily },
        fill: "gray",
        text: tupleIndex,
      }).name("label"),
      typeof tupleData === "string"
        ? text({
            font: { size: 24, family: fontFamily },
            fill: "black",
            text: tupleData,
          }).name(valTag)
        : text({ font: { size: 24, family: fontFamily }, text: "" }).hidden().name(
            valTag
          ),
    ]).relate(({ box, label, val }) => [
      Constraint.align({ x: "middle", y: "middle" }, [val, box]),
      // y-down free space: "start" is the top edge — keep the index label in
      // the top-left of the cell (issue #143/#16).
      Constraint.align({ x: "start", y: "start" }, [label, box]),
    ]);
  }
);
