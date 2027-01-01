# Type rules prototype

A prototype of typing rules for the data, the operators and the coordinate
systems of a chart. It is a design sketch and is not part of the library. The
proposal itself is the Hierarchy and Rules tabs of the
[GoFish Type System page](https://claude.ai/artifact/AofV4dWnFyeZiFunfxKjKs).

- `check.ts` reads a chart's serialized form and a table's declared types, and
  reports what each axis holds and what does not fit.
- `examples.ts` runs 35 small specs through the checker and through the layout
  on this branch. 16 should draw and 19 should not. They were picked by hand, so
  the counts say what the rules cover, not how often the errors happen.
- `laws.ts` draws small charts and checks which claims survive a change that
  should not matter, such as °C to °F, and which laws the operators keep.
- `hierarchy.ts` derives which questions a name, level, angle, point, size and
  vector can each answer, from the changes that do not matter to them.
- `coords.ts` measures what each coordinate system does to equal lengths and
  areas.

Run any of them from `packages/gofish-graphics`:

```bash
npx tsx ../../proposals/type-rules/laws.ts
```

The rules that are now in the library are drawn by the stories
`Forward Syntax/Bar/Bar Needs Zero`, `Forward Syntax/Bar/Declared Ends` and
`Forward Syntax/Cyclic`.
